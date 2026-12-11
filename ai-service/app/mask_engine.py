"""
Mask Detection Engine — singleton wrapper for MobileNetV2 ONNX mask classification model.

Trained on real cropped face images (chandrikadeb7 / Dao-Dung on Hugging Face).
Input: [1, 224, 224, 3] float32 in [-1.0, 1.0] range, RGB order (NHWC).
Output: [1, 2] softmax probabilities:
    Index 0: mask (with_mask)
    Index 1: no_mask (without_mask)
"""

import hashlib
import logging
from pathlib import Path
from typing import cast

import cv2
import numpy as np
import onnxruntime as ort

from app import config

logger = logging.getLogger("ai_service")

# ──────────────────────────────────────────────
# Module-level singleton
# ──────────────────────────────────────────────
_session: ort.InferenceSession | None = None
_input_name: str = ""
_output_name: str = ""


def _compute_sha256(file_path: Path) -> str:
    """Compute SHA256 checksum of a file."""
    sha = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(65536):
            sha.update(chunk)
    return sha.hexdigest().lower()


def init(model_path: str | None = None, force_reload: bool = False) -> None:
    """Load the ONNX mask classification model. Fail-fast on error."""
    global _session, _input_name, _output_name

    if _session is not None and not force_reload and model_path is None:
        return

    if not config.MASK_DETECTION_ENABLED:
        logger.info("[MaskEngine] Mask detection DISABLED (MASK_DETECTION_ENABLED=false)")
        return

    raw_path = model_path or str(config.MASK_MODEL_PATH)
    path = Path(raw_path)

    # 1. Fail-fast if model file is missing
    if not path.is_file():
        raise RuntimeError(
            f"[MaskEngine] Model file not found at {path}. "
            "Please ensure mask_detector.onnx exists in ai-service/models/."
        )

    # 2. Checksum validation (log warning if mismatch)
    actual_sha256 = _compute_sha256(path)
    if actual_sha256 != config.MASK_MODEL_SHA256:
        logger.warning(
            f"[MaskEngine] Model SHA256 mismatch! Expected {config.MASK_MODEL_SHA256}, got {actual_sha256}. "
            "Proceeding, but ensure model matches the expected architecture."
        )

    # 3. Create ONNX Runtime Session
    sess_options = ort.SessionOptions()
    if config.ORT_INTRA_OP_NUM_THREADS > 0:
        sess_options.intra_op_num_threads = config.ORT_INTRA_OP_NUM_THREADS
    _session = ort.InferenceSession(
        str(path),
        sess_options=sess_options,
        providers=["CPUExecutionProvider"],
    )

    # 4. Dynamically discover input and output tensor names (do NOT hardcode)
    _input_name = _session.get_inputs()[0].name
    _output_name = _session.get_outputs()[0].name
    input_shape = _session.get_inputs()[0].shape
    output_shape = _session.get_outputs()[0].shape

    # 5. Self-test with dummy tensor: verify shape and softmax sum
    dummy_input = np.zeros((1, 224, 224, 3), dtype=np.float32)
    test_out = cast(np.ndarray, _session.run([_output_name], {_input_name: dummy_input})[0])
    if test_out.shape != (1, 2):
        raise RuntimeError(f"[MaskEngine] Self-test failed: expected output shape (1, 2), got {test_out.shape}")
    prob_sum = float(np.sum(test_out[0]))
    if abs(prob_sum - 1.0) > 1e-2:
        raise RuntimeError(f"[MaskEngine] Self-test failed: output probabilities do not sum to 1.0 ({prob_sum})")

    logger.info(f"[MaskEngine] Model loaded successfully: {path} (sha256={actual_sha256[:8]}...)")
    logger.info(f"[MaskEngine]   input : {_input_name} {input_shape} (RGB, [-1, 1], NHWC)")
    logger.info(f"[MaskEngine]   output: {_output_name} {output_shape} [0: mask, 1: no_mask]")


def _get_session() -> ort.InferenceSession | None:
    return _session


# ──────────────────────────────────────────────
# Preprocessing helpers
# ──────────────────────────────────────────────

def _preprocess(image: np.ndarray, bbox: list[int]) -> np.ndarray:
    """
    Safely crop face bbox with boundary clamping, add 5% margin, convert BGR->RGB,
    resize to 224x224, and apply MobileNetV2 normalization [-1.0, 1.0].
    
    Returns: numpy array of shape [1, 224, 224, 3], float32 (NHWC).
    """
    src_h, src_w = image.shape[:2]

    # 1. Clamp bbox within image bounds (support dict, Pydantic BBox, or sequence/numpy)
    if isinstance(bbox, dict):
        x1 = max(0, int(bbox.get("x1", 0)))
        y1 = max(0, int(bbox.get("y1", 0)))
        x2 = min(src_w - 1, int(bbox.get("x2", src_w - 1)))
        y2 = min(src_h - 1, int(bbox.get("y2", src_h - 1)))
    elif hasattr(bbox, "x1") and hasattr(bbox, "y1"):
        x1 = max(0, int(getattr(bbox, "x1")))
        y1 = max(0, int(getattr(bbox, "y1")))
        x2 = min(src_w - 1, int(getattr(bbox, "x2")))
        y2 = min(src_h - 1, int(getattr(bbox, "y2")))
    else:
        x1 = max(0, int(bbox[0]))
        y1 = max(0, int(bbox[1]))
        x2 = min(src_w - 1, int(bbox[2]))
        y2 = min(src_h - 1, int(bbox[3]))

    # 2. Add 5% context margin
    bw = max(x2 - x1, 1)
    bh = max(y2 - y1, 1)
    mx = int(bw * 0.05)
    my = int(bh * 0.05)
    cx1 = max(0, x1 - mx)
    cy1 = max(0, y1 - my)
    cx2 = min(src_w - 1, x2 + mx)
    cy2 = min(src_h - 1, y2 + my)

    cropped = image[cy1 : cy2 + 1, cx1 : cx2 + 1]

    # Handle edge case: empty crop
    if cropped.size == 0:
        cropped = np.zeros((config.MASK_INPUT_SIZE[1], config.MASK_INPUT_SIZE[0], 3), dtype=np.uint8)

    # 3. Convert OpenCV BGR to RGB
    rgb = cv2.cvtColor(cropped, cv2.COLOR_BGR2RGB)

    # 4. Resize to target (224, 224)
    resized = cv2.resize(
        rgb,
        config.MASK_INPUT_SIZE,
        interpolation=cv2.INTER_LINEAR,
    )

    # 5. MobileNetV2 normalization: (pixel / 127.5) - 1.0 => [-1.0, 1.0]
    tensor = (resized.astype(np.float32) / 127.5) - 1.0

    # 6. Add batch dimension: [1, 224, 224, 3] (NHWC)
    return np.expand_dims(tensor, axis=0)


# ──────────────────────────────────────────────
# Public API
# ──────────────────────────────────────────────

def predict(img: np.ndarray, bbox: list[int]) -> dict:
    """
    Run mask detection on detected face.

    Args:
        img: BGR image (full frame, numpy array)
        bbox: [x1, y1, x2, y2] from InsightFace detection

    Returns:
        {
            "mask_score": float,     # 0.0 -> 1.0 (Index 0: probability of wearing mask)
            "no_mask_score": float,  # 0.0 -> 1.0 (Index 1: probability of no mask)
        }
    """
    session = _get_session()
    if session is None or not config.MASK_DETECTION_ENABLED:
        return {"mask_score": 0.0, "no_mask_score": 1.0}

    input_tensor = _preprocess(img, bbox)
    raw_output = cast(np.ndarray, session.run([_output_name], {_input_name: input_tensor})[0])
    probs = raw_output[0]

    mask_score = float(probs[0])
    no_mask_score = float(probs[1])

    return {
        "mask_score": round(mask_score, 4),
        "no_mask_score": round(no_mask_score, 4),
    }
