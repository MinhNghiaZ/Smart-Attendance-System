import io
from PIL import Image, ImageOps
import cv2
import numpy as np
from insightface.app import FaceAnalysis

from app import config

# ──────────────────────────────────────────────
# Module-level singleton
# ──────────────────────────────────────────────
_engine: FaceAnalysis | None = None


def init() -> None:
    """Load the InsightFace model. Call once at app startup."""
    global _engine
    if _engine is not None:
        return

    _engine = FaceAnalysis(
        name=config.MODEL_NAME,
        allowed_modules=["detection", "recognition"],
        providers=["CPUExecutionProvider"],
    )
    _engine.prepare(ctx_id=config.CTX_ID, det_size=config.DET_SIZE)
    loaded_modules = list(_engine.models.keys()) if hasattr(_engine, "models") else []
    print(
        f"[FaceEngine] Model '{config.MODEL_NAME}' loaded "
        f"(ctx_id={config.CTX_ID}, modules={loaded_modules})"
    )


def get_engine() -> FaceAnalysis:
    """Return the loaded engine; raises if not initialised."""
    if _engine is None:
        raise RuntimeError("FaceEngine not initialised — call init() first")
    return _engine


# ──────────────────────────────────────────────
# Public helpers
# ──────────────────────────────────────────────

def _bytes_to_cv2(image_bytes: bytes) -> np.ndarray:
    """Convert raw image bytes to a correctly-oriented BGR OpenCV image.

    Uses PIL.ImageOps.exif_transpose to automatically rotate/flip the image
    according to mobile camera EXIF orientation tags (e.g. Orientation 6 or 8)
    before converting to OpenCV BGR format. This fixes rotated face issues on mobile.
    """
    try:
        pil_img = Image.open(io.BytesIO(image_bytes))
        pil_img = ImageOps.exif_transpose(pil_img)
        if pil_img.mode != "RGB":
            pil_img = pil_img.convert("RGB")
        rgb_arr = np.array(pil_img)
        return cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2BGR)
    except Exception:
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("Cannot decode image — check the file format")
        return img


def detect_faces(image_bytes: bytes) -> list[dict]:
    """
    Detect all faces in an image.
    Returns a list of dicts with keys: bbox, embedding, det_score, kps.
    """
    _, results = detect_faces_with_image(image_bytes)
    return results


def _face_area(face) -> float:
    b = face.bbox
    return max(1.0, float(b[2] - b[0]) * float(b[3] - b[1]))


def _filter_dominant_foreground_face(faces: list) -> list:
    """
    In a crowded classroom, a classmate sitting at a desk behind the student may
    appear small in the corner of the frame. If the foreground face's bounding-box
    area is at least 2.5x larger than the second-largest face, keep only the
    dominant foreground face so the student is not falsely rejected with
    MULTIPLE_FACES_DETECTED. If two faces are of comparable size (<2.5x ratio),
    preserve all faces so MULTIPLE_FACES_DETECTED is still raised.
    """
    if len(faces) <= 1:
        return faces
    sorted_faces = sorted(faces, key=_face_area, reverse=True)
    primary_area = _face_area(sorted_faces[0])
    secondary_area = _face_area(sorted_faces[1])
    if primary_area >= secondary_area * 2.5:
        return [sorted_faces[0]]
    return sorted_faces


def detect_faces_with_image(image_bytes: bytes) -> tuple[np.ndarray, list[dict]]:
    """
    Detect all faces in an image — returns BOTH the raw BGR image and face data.

    This is needed by the anti-spoof engine, which requires the full-frame
    image (not just embeddings) to crop faces with a wider context scale.

    Handles classroom & mobile camera edge cases:
      1. Close-up face (>80% of frame) where SCRFD returns 0 faces: retries with
         a 30% BORDER_REPLICATE margin around the frame.
      2. Sideways/rotated mobile frame (90°/270°) when still 0 faces: retries
         rotated orientations so landscape captures do not fail with NO_FACE.
      3. Classroom background classmate: filters out small background faces when
         the primary foreground face is >= 2.5x larger in area.
      4. Moderately close face (>58% of frame or near border): pads with 25%
         BORDER_REPLICATE so MiniFASNetV2 (scale=2.7) has full context.

    Returns: (cv2_image, [{"bbox": ..., "embedding": ..., "det_score": ..., "kps": ...}])
    """
    img = _bytes_to_cv2(image_bytes)
    engine = get_engine()
    source_h, source_w = img.shape[:2]
    faces = engine.get(img)

    if not faces and img.size > 0:
        h, w = img.shape[:2]
        pad_y = max(16, int(h * 0.30))
        pad_x = max(16, int(w * 0.30))
        padded_img = cv2.copyMakeBorder(
            img, pad_y, pad_y, pad_x, pad_x, cv2.BORDER_REPLICATE
        )
        padded_faces = engine.get(padded_img)
        if padded_faces:
            img = padded_img
            faces = padded_faces
        else:
            for rot_code in (cv2.ROTATE_90_CLOCKWISE, cv2.ROTATE_90_COUNTERCLOCKWISE):
                rot_img = cv2.rotate(img, rot_code)
                rot_faces = engine.get(rot_img)
                if not rot_faces:
                    rh, rw = rot_img.shape[:2]
                    r_pad_y, r_pad_x = max(16, int(rh * 0.30)), max(16, int(rw * 0.30))
                    rot_padded = cv2.copyMakeBorder(
                        rot_img, r_pad_y, r_pad_y, r_pad_x, r_pad_x, cv2.BORDER_REPLICATE
                    )
                    rot_faces = engine.get(rot_padded)
                    if rot_faces:
                        rot_img = rot_padded
                if rot_faces:
                    source_h, source_w = source_w, source_h
                    img = rot_img
                    faces = rot_faces
                    break

    faces = _filter_dominant_foreground_face(faces)

    too_close = False
    if len(faces) == 1 and img.size > 0:
        h, w = img.shape[:2]
        b = faces[0].bbox
        bw = float(b[2] - b[0])
        bh = float(b[3] - b[1])
        # Measure against the uploaded frame before any detector padding.
        too_close = max(bw / source_w, bh / source_h) >= 0.85
        near_border = (
            b[0] < w * 0.06
            or b[1] < h * 0.06
            or b[2] > w * 0.94
            or b[3] > h * 0.94
        )
        if max(bw / max(w, 1), bh / max(h, 1)) > 0.58 or near_border:
            pad_y = max(16, int(h * 0.25))
            pad_x = max(16, int(w * 0.25))
            img = cv2.copyMakeBorder(
                img, pad_y, pad_y, pad_x, pad_x, cv2.BORDER_REPLICATE
            )
            faces[0].bbox = faces[0].bbox + np.array(
                [pad_x, pad_y, pad_x, pad_y], dtype=faces[0].bbox.dtype
            )
            if getattr(faces[0], "kps", None) is not None:
                faces[0].kps = faces[0].kps + np.array(
                    [pad_x, pad_y], dtype=faces[0].kps.dtype
                )

    results = []
    for face in faces:
        kps = getattr(face, "kps", None)
        results.append({
            "too_close": too_close,
            "bbox": face.bbox.astype(int).tolist(),
            "det_score": float(face.det_score),
            "embedding": face.normed_embedding,
            "kps": kps.astype(float).tolist() if kps is not None else None,
        })
    return img, results


def extract_embedding(image_bytes: bytes) -> np.ndarray | None:
    """
    Extract the 512-d embedding from the *largest* face in the image.
    Returns None if no face is detected.
    """
    faces = detect_faces(image_bytes)
    if not faces:
        return None

    # Pick the face with the largest bounding-box area
    def bbox_area(f: dict) -> int:
        b = f["bbox"]
        return (b[2] - b[0]) * (b[3] - b[1])

    best = max(faces, key=bbox_area)
    return best["embedding"]


def compare(emb1: np.ndarray, emb2: np.ndarray) -> float:
    """Cosine similarity between two normalised embeddings (range -1 … 1)."""
    return float(np.dot(emb1, emb2))
