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

    _engine = FaceAnalysis(name=config.MODEL_NAME)
    _engine.prepare(ctx_id=config.CTX_ID, det_size=config.DET_SIZE)
    print(f"[FaceEngine] Model '{config.MODEL_NAME}' loaded  (ctx_id={config.CTX_ID})")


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


def detect_faces_with_image(image_bytes: bytes) -> tuple[np.ndarray, list[dict]]:
    """
    Detect all faces in an image — returns BOTH the raw BGR image and face data.

    This is needed by the anti-spoof engine, which requires the full-frame
    image (not just embeddings) to crop faces with a wider context scale.

    Handles the close-up face edge case in two ways:
      1. If SCRFD finds 0 faces on the raw image (because a close-up face fills
         >80% of the frame with no head/background boundary), retries once with
         a 30% BORDER_REPLICATE margin around the frame.
      2. If SCRFD finds a face that occupies >58% of the frame (or touches the
         frame border), pads the frame with a 25% BORDER_REPLICATE margin and
         shifts the bbox/keypoints accordingly so MiniFASNetV2 (scale=2.7)
         has sufficient context.

    Returns: (cv2_image, [{"bbox": ..., "embedding": ..., "det_score": ..., "kps": ...}])
    """
    img = _bytes_to_cv2(image_bytes)
    engine = get_engine()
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
    elif len(faces) == 1 and img.size > 0:
        h, w = img.shape[:2]
        b = faces[0].bbox
        bw = float(b[2] - b[0])
        bh = float(b[3] - b[1])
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
            "bbox": face.bbox.astype(int).tolist(),
            "det_score": float(face.det_score),
            "embedding": face.normed_embedding,
            "kps": kps.astype(int).tolist() if kps is not None else None,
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
