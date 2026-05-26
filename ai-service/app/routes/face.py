"""Face recognition API endpoints."""

from fastapi import APIRouter, File, Form, UploadFile, HTTPException

from app import config, face_engine, embedding_store, antispoof_engine
from app.schemas import (
    AntiSpoofResult,
    RegisterResponse,
    DetectResponse,
    DetectedFace,
    BBox,
    RecognizeResponse,
    FaceMatch,
    PersonListResponse,
    PersonInfo,
)

router = APIRouter(prefix="/api/faces", tags=["faces"])


# ── Register a face ──────────────────────────

@router.post("/register", response_model=RegisterResponse)
async def register_face(
    person_id: str = Form(..., description="Unique ID (e.g. employee code)"),
    name: str = Form(..., description="Display name"),
    file: UploadFile = File(..., description="Photo containing exactly one face"),
):
    """Upload a photo to register a person's face embedding."""
    image_bytes = await file.read()

    # 1. Detect faces (need raw image for anti-spoof)
    img, faces = face_engine.detect_faces_with_image(image_bytes)

    if not faces:
        raise HTTPException(status_code=400, detail="No face detected in the image")
    if len(faces) > 1:
        raise HTTPException(status_code=400, detail="Multiple faces detected — only 1 allowed for registration")

    best_face = faces[0]

    # 2. Anti-Spoof check
    antispoof_result = None
    if config.FAS_ENABLED:
        result = antispoof_engine.predict(img, best_face["bbox"])
        antispoof_result = AntiSpoofResult(**result)
        if not result["is_real"]:
            raise HTTPException(
                status_code=403,
                detail=f"Spoof detected — fake face rejected (real_score={result['real_score']:.4f})",
            )

    # 3. Save embedding
    embedding_store.save_embedding(person_id, name, best_face["embedding"])

    return RegisterResponse(
        success=True,
        message=f"Registered '{name}' (ID: {person_id})",
        person_id=person_id,
        antispoof=antispoof_result,
    )


# ── Recognize faces ──────────────────────────

@router.post("/recognize", response_model=RecognizeResponse)
async def recognize_faces(
    file: UploadFile = File(..., description="Photo to recognize faces in"),
):
    """Detect all faces and match them against the registered database."""
    image_bytes = await file.read()

    # 1. Detect faces (need raw image for anti-spoof)
    img, detected = face_engine.detect_faces_with_image(image_bytes)

    if not detected:
        return RecognizeResponse(total_faces=0, recognized=[], unknown_count=0)

    # 2. Anti-Spoof check (reject entire frame if any face is fake)
    antispoof_results = None
    if config.FAS_ENABLED:
        antispoof_results = []
        for face in detected:
            result = antispoof_engine.predict(img, face["bbox"])
            antispoof_results.append(AntiSpoofResult(**result))
            if not result["is_real"]:
                raise HTTPException(
                    status_code=403,
                    detail=f"Spoof detected — fake face rejected (real_score={result['real_score']:.4f})",
                )

    # 3. Match against registered embeddings
    recognized: list[FaceMatch] = []
    unknown_count = 0

    for face in detected:
        match = embedding_store.find_match(face["embedding"])
        b = face["bbox"]
        bbox = BBox(x1=b[0], y1=b[1], x2=b[2], y2=b[3])

        if match:
            recognized.append(FaceMatch(
                person_id=match["person_id"],
                name=match["name"],
                similarity=match["similarity"],
                bbox=bbox,
            ))
        else:
            unknown_count += 1

    return RecognizeResponse(
        total_faces=len(detected),
        recognized=recognized,
        unknown_count=unknown_count,
        antispoof=antispoof_results,
    )


# ── Detect faces (no recognition) ────────────

@router.post("/detect", response_model=DetectResponse)
async def detect_faces(
    file: UploadFile = File(..., description="Photo to detect faces in"),
):
    """Detect all faces in an image — returns bounding boxes only."""
    image_bytes = await file.read()
    detected = face_engine.detect_faces(image_bytes)

    faces = [
        DetectedFace(
            bbox=BBox(x1=f["bbox"][0], y1=f["bbox"][1], x2=f["bbox"][2], y2=f["bbox"][3]),
            det_score=round(f["det_score"], 4),
        )
        for f in detected
    ]
    return DetectResponse(total_faces=len(faces), faces=faces)


# ── List registered persons ──────────────────

@router.get("", response_model=PersonListResponse)
async def list_persons():
    """List all registered persons."""
    persons = embedding_store.list_all()
    return PersonListResponse(
        total=len(persons),
        persons=[PersonInfo(**p) for p in persons],
    )


# ── Delete a person ──────────────────────────

@router.delete("/{person_id}")
async def delete_person(person_id: str):
    """Remove a registered person and their embedding."""
    removed = embedding_store.delete_embedding(person_id)
    if not removed:
        raise HTTPException(status_code=404, detail=f"Person '{person_id}' not found")
    return {"success": True, "message": f"Deleted person '{person_id}'"}
