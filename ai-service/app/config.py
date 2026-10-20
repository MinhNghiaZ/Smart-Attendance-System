import os
from pathlib import Path

# ──────────────────────────────────────────────
# Model settings
# ──────────────────────────────────────────────
MODEL_NAME: str = "buffalo_l"          # buffalo_l (accurate) | buffalo_sc (fast/light)
DET_SIZE: tuple[int, int] = (640, 640) # Detection input size
CTX_ID: int = -1                       # -1 = CPU, 0 = first GPU

# ──────────────────────────────────────────────
# Recognition settings
# ──────────────────────────────────────────────
SIMILARITY_THRESHOLD: float = float(os.getenv("SIMILARITY_THRESHOLD", "0.65"))

# ──────────────────────────────────────────────
# Storage paths
# ──────────────────────────────────────────────
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
EMBEDDINGS_DIR = DATA_DIR / "embeddings"

# Ensure directories exist
EMBEDDINGS_DIR.mkdir(parents=True, exist_ok=True)

# ──────────────────────────────────────────────
# Anti-Spoofing settings
# ──────────────────────────────────────────────
FAS_MODEL_PATH: Path = BASE_DIR / "models" / "MiniFASNetV2.onnx"
FAS_THRESHOLD: float = float(os.getenv("FAS_THRESHOLD", "0.6"))
FAS_CROP_SCALE: float = 2.7
FAS_INPUT_SIZE: tuple[int, int] = (80, 80)
FAS_ENABLED: bool = os.getenv("FAS_ENABLED", "true").lower() == "true"

# ──────────────────────────────────────────────
# Mask Detection settings
# ──────────────────────────────────────────────
MASK_MODEL_PATH: Path = BASE_DIR / "models" / "mask_detector.onnx"
MASK_MODEL_SHA256: str = "fcc9e8d5a19b8000e11fbae4e2cb40315c477c32c5dbf533d3a00f84fd258c00"
MASK_INPUT_SIZE: tuple[int, int] = (224, 224)
MASK_DETECTION_ENABLED: bool = os.getenv("MASK_DETECTION_ENABLED", "true").lower() == "true"

