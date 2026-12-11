"""
Anti-Spoofing Engine — singleton wrapper for MiniFASNetV2 ONNX model.

Uses Silent-Face-Anti-Spoofing preprocessing:
  1. Crop face from full image with scale=2.7
  2. Resize → 80×80
  3. Keep float32 on [0, 255] range — MiniFASNetV2 is trained WITHOUT
     the (pixel - 127.5) / 128.0 normalization. Do NOT apply it.
  4. Transpose: HWC → CHW
  5. Add batch dim: [1, 3, 80, 80]

Reference: https://github.com/yakhyo/face-anti-spoofing
"""

from typing import cast

import cv2
import numpy as np
import onnxruntime as ort

from app import config

# ──────────────────────────────────────────────
# Module-level singleton
# ──────────────────────────────────────────────
_session: ort.InferenceSession | None = None
_input_name: str = ""
_output_name: str = ""


def init(model_path: str | None = None) -> None:
    """Load the ONNX anti-spoofing model. Call once at app startup."""
    global _session, _input_name, _output_name

    if _session is not None:
        return

    path = model_path or str(config.FAS_MODEL_PATH)
    sess_options = ort.SessionOptions()
    if config.ORT_INTRA_OP_NUM_THREADS > 0:
        sess_options.intra_op_num_threads = config.ORT_INTRA_OP_NUM_THREADS
    _session = ort.InferenceSession(
        path,
        sess_options=sess_options,
        providers=["CPUExecutionProvider"],
    )

    _input_name = _session.get_inputs()[0].name
    _output_name = _session.get_outputs()[0].name

    # Log model metadata
    input_shape = _session.get_inputs()[0].shape
    output_shape = _session.get_outputs()[0].shape
    print(f"[AntiSpoof] Model loaded: {path}")
    print(f"[AntiSpoof]   input : {_input_name} {input_shape}")
    print(f"[AntiSpoof]   output: {_output_name} {output_shape}")


def _get_session() -> ort.InferenceSession:
    if _session is None:
        raise RuntimeError("AntiSpoof engine not initialised — call init() first")
    return _session


# ──────────────────────────────────────────────
# Preprocessing helpers
# ──────────────────────────────────────────────

def _crop_face(image: np.ndarray, bbox: list[int], scale: float) -> np.ndarray:
    """
    Crop face region from image with extra context (scale factor) matching reference logic.

    Args:
        image: BGR image (H, W, C)
        bbox: [x1, y1, x2, y2] from face detector
        scale: How much context to include around the face (2.7 = wide crop)

    Returns:
        Cropped and resized face image (80×80×3)
    """
    src_h, src_w = image.shape[:2]

    # Convert xyxy → xywh
    x1, y1, x2, y2 = bbox
    x, y = int(x1), int(y1)
    box_w = int(x2 - x1)
    box_h = int(y2 - y1)

    # Compute effective scale (clamped to image bounds)
    effective_scale = min(
        (src_h - 1) / max(box_h, 1),
        (src_w - 1) / max(box_w, 1),
        scale,
    )

    new_w = box_w * effective_scale
    new_h = box_h * effective_scale

    center_x = x + box_w / 2
    center_y = y + box_h / 2

    # Compute crop coordinates (clamped to image)
    cx1 = max(0, int(center_x - new_w / 2))
    cy1 = max(0, int(center_y - new_h / 2))
    cx2 = min(src_w - 1, int(center_x + new_w / 2))
    cy2 = min(src_h - 1, int(center_y + new_h / 2))

    cropped = image[cy1 : cy2 + 1, cx1 : cx2 + 1]
    resized = cv2.resize(
        cropped,
        config.FAS_INPUT_SIZE[::-1],
        interpolation=cv2.INTER_LINEAR,
    )
    return resized


def _preprocess(image: np.ndarray, bbox: list[int]) -> np.ndarray:
    """
    Full preprocessing pipeline: crop → convert to float32 → transpose → batch.

    Returns: numpy array of shape [1, 3, 80, 80], float32
    """
    face = _crop_face(image, bbox, config.FAS_CROP_SCALE)

    # Convert to float32 (MiniFASNet models expect [0, 255] float32 scale)
    face = face.astype(np.float32)

    # HWC → CHW
    face = np.transpose(face, (2, 0, 1))

    # Add batch dimension
    face = np.expand_dims(face, axis=0)

    return face


def _softmax(x: np.ndarray) -> np.ndarray:
    """Numerically stable softmax. Handles both rank-1 (N,) and rank-2 (B, N) tensors."""
    if x.ndim == 1:
        x = x[np.newaxis, :]  # (N,) → (1, N) to allow axis=1 ops
    e_x = np.exp(x - np.max(x, axis=1, keepdims=True))
    return e_x / np.sum(e_x, axis=1, keepdims=True)


# ──────────────────────────────────────────────
# Public API
# ──────────────────────────────────────────────

def predict(img: np.ndarray, bbox: list[int]) -> dict:
    """
    Run anti-spoofing prediction on a detected face.

    Args:
        img: BGR image (full frame, numpy array)
        bbox: [x1, y1, x2, y2] from InsightFace detection

    Returns:
        {
            "is_real": bool,
            "real_score": float,   # 0.0 → 1.0
            "fake_score": float,   # 0.0 → 1.0
        }
    """
    session = _get_session()

    # Preprocess
    input_tensor = _preprocess(img, bbox)

    # Inference
    raw_output = cast(np.ndarray, session.run([_output_name], {_input_name: input_tensor})[0])

    # Softmax → probabilities
    probs = _softmax(raw_output)[0]  # shape: (2,)

    # Output convention for Silent-FAS (MiniFASNetV2): [fake_prob, real_prob]
    # Index 0 = fake (spoof), Index 1 = real (live)
    fake_score = float(probs[0])
    real_score = float(probs[1])

    is_real = real_score >= config.FAS_THRESHOLD

    return {
        "is_real": is_real,
        "real_score": round(real_score, 4),
        "fake_score": round(fake_score, 4),
    }
