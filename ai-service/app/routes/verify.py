"""Canonical face verification endpoint.

POST /api/faces/verify
  - Accepts a single face image (multipart/form-data).
  - Runs mask detection (MobileNetV2) if MASK_DETECTION_ENABLED.
  - Runs sunglasses / eye occlusion detection (occlusion_engine).
  - Runs anti-spoof liveness detection (MiniFASNetV2) if FAS_ENABLED.
  - Extracts a 512-dimensional ArcFace embedding (InsightFace buffalo_l).
  - Returns liveness result + embedding to the NestJS backend.
  - Does NOT persist any data — fully stateless.

HTTP Status Code Contract (enforced for single-retry-layer policy):
  - 200 OK              : Liveness passed, embedding extracted successfully.
  - 400 Bad Request     : Client/input validation failures — not retryable.
                          error_code: NO_FACE_DETECTED | MULTIPLE_FACES_DETECTED | MASK_DETECTED | SUNGLASSES_DETECTED
  - 403 Forbidden       : Spoof detected — not retryable.
                          error_code: SPOOF_DETECTED
  - 422 Unprocessable   : FastAPI automatic schema validation failure.
  - 500 Internal        : Transient server/infrastructure fault — retryable by BullMQ.
"""

import logging
from fastapi import APIRouter, File, HTTPException, UploadFile

from app import antispoof_engine, config, face_engine, mask_engine, occlusion_engine
from app.schemas import BBox, VerifyResponse
from app.face_orientation import is_facing_camera

logger = logging.getLogger("ai_service")

router = APIRouter(prefix="/api/faces", tags=["faces"])


@router.post("/verify", response_model=VerifyResponse, summary="Liveness + embedding extraction")
async def verify_face(
    file: UploadFile = File(..., description="Cropped 1:1 face image (JPEG/PNG)"),
) -> VerifyResponse:
    """Run mask scoring, sunglasses check, liveness detection, and extract a 512-dim ArcFace embedding.

    Returns the embedding + liveness + mask_score + sunglasses_score to NestJS for verification.
    Never stores anything to disk.
    """
    image_bytes = await file.read(5 * 1024 * 1024 + 1)
    if len(image_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds 5 MB")
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image")
    logger.info(f"[AI-Service:Verify] Received image: {len(image_bytes)} bytes | filename={file.filename}")

    # ── 1. Detect faces ───────────────────────────────────────────────────────
    try:
        img, faces = face_engine.detect_faces_with_image(image_bytes)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid image") from None

    if not faces:
        logger.warning(f"[AI-Service:Verify] NO_FACE_DETECTED in image ({len(image_bytes)} bytes)")
        raise HTTPException(
            status_code=400,
            detail={
                "message": "No face detected in the image",
                "error_code": "NO_FACE_DETECTED",
            },
        )

    if len(faces) > 1:
        logger.warning(f"[AI-Service:Verify] MULTIPLE_FACES_DETECTED: {len(faces)} faces found!")
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Multiple faces detected — exactly 1 required",
                "error_code": "MULTIPLE_FACES_DETECTED",
            },
        )

    best_face = faces[0]
    if not is_facing_camera(best_face.get("kps")):
        raise HTTPException(
            status_code=400,
            detail={"message": "Please look straight at the camera", "error_code": "FACE_NOT_FRONTAL"},
        )
    b = best_face["bbox"]
    det_score = best_face.get("det_score", 0.0)
    bbox = BBox(x1=int(b[0]), y1=int(b[1]), x2=int(b[2]), y2=int(b[3]))
    logger.info(f"[AI-Service:Verify] Face detected: bbox=[{bbox.x1}, {bbox.y1}, {bbox.x2}, {bbox.y2}], det_score={det_score:.4f}")

    # ── 2. Mask detection scoring (Check mask BEFORE Anti-Spoof) ─────────────
    mask_score = 0.0
    if config.MASK_DETECTION_ENABLED:
        mask_res = mask_engine.predict(img, best_face["bbox"])
        mask_score = mask_res["mask_score"]
        logger.info(f"[AI-Service:Verify] Mask score: mask_score={mask_score:.4f} | no_mask_score={mask_res['no_mask_score']:.4f}")

    # ── 3. Sunglasses / Eye occlusion check ──────────────────────────────────
    sunglasses_res = occlusion_engine.predict_sunglasses(
        img, best_face["bbox"], best_face.get("kps")
    )
    sunglasses_score = sunglasses_res["sunglasses_score"]
    logger.info(f"[AI-Service:Verify] Sunglasses: score={sunglasses_score:.4f} | is_sunglasses={sunglasses_res['is_sunglasses']}")

    if sunglasses_res["is_sunglasses"]:
        logger.warning(f"[AI-Service:Verify] SUNGLASSES_DETECTED! score={sunglasses_score:.4f}")
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Sunglasses detected — please remove sunglasses",
                "error_code": "SUNGLASSES_DETECTED",
                "sunglasses_score": round(sunglasses_score, 4),
            },
        )

    # ── 4. Anti-spoof liveness check ─────────────────────────────────────────
    is_real = True
    real_score = 1.0
    fake_score = 0.0

    if config.FAS_ENABLED:
        result = antispoof_engine.predict(img, best_face["bbox"])
        is_real = result["is_real"]
        real_score = result["real_score"]
        fake_score = result["fake_score"]
        logger.info(f"[AI-Service:Verify] Anti-Spoof: is_real={is_real} | real_score={real_score:.4f} (threshold={config.FAS_THRESHOLD}) | fake_score={fake_score:.4f}")

        if not is_real:
            # If a mask was detected, FAS often fails due to synthetic/paper texture of the mask.
            # Prioritize MASK_DETECTED error code so client gets the actionable feedback.
            if mask_score >= 0.70:
                logger.warning(f"[AI-Service:Verify] Mask detected during FAS failure: mask_score={mask_score:.4f} >= 0.70")
                raise HTTPException(
                    status_code=400,
                    detail={
                        "message": "Face mask detected — please remove mask",
                        "error_code": "MASK_DETECTED",
                        "mask_score": round(mask_score, 4),
                    },
                )

            logger.warning(f"[AI-Service:Verify] SPOOF_DETECTED! real_score={real_score:.4f} < threshold={config.FAS_THRESHOLD}")
            raise HTTPException(
                status_code=403,
                detail={
                    "message": "Spoof detected — fake face rejected",
                    "error_code": "SPOOF_DETECTED",
                    "real_score": round(real_score, 4),
                    "fake_score": round(fake_score, 4),
                },
            )

    # ── 5. Extract embedding (512-dim float vector) ───────────────────────────
    embedding: list[float] = [float(v) for v in best_face["embedding"]]
    logger.info("[AI-Service:Verify] Embedding extracted: 512-d vector ready -> returning to Backend")

    return VerifyResponse(
        is_real=is_real,
        real_score=round(real_score, 4),
        fake_score=round(fake_score, 4),
        mask_score=round(mask_score, 4),
        sunglasses_score=round(sunglasses_score, 4),
        embedding=embedding,
        bbox=bbox,
    )
