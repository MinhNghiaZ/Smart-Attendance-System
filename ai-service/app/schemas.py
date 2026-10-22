"""Pydantic response / request schemas."""

from pydantic import BaseModel, Field


# ── Anti-Spoofing ─────────────────────────────

class AntiSpoofResult(BaseModel):
    is_real: bool
    real_score: float
    fake_score: float


# ── Register ──────────────────────────────────

class RegisterResponse(BaseModel):
    success: bool
    message: str
    person_id: str | None = None
    antispoof: AntiSpoofResult | None = None


# ── Detect ────────────────────────────────────

class BBox(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int


class DetectedFace(BaseModel):
    bbox: BBox
    det_score: float


class DetectResponse(BaseModel):
    total_faces: int
    faces: list[DetectedFace]


# ── Recognize ─────────────────────────────────

class FaceMatch(BaseModel):
    person_id: str
    name: str
    similarity: float
    bbox: BBox


class RecognizeResponse(BaseModel):
    total_faces: int
    recognized: list[FaceMatch]
    unknown_count: int
    antispoof: list[AntiSpoofResult] | None = None


# ── List ──────────────────────────────────────

class PersonInfo(BaseModel):
    person_id: str
    name: str
    registered_at: str


class PersonListResponse(BaseModel):
    total: int
    persons: list[PersonInfo]


# ── Verify (canonical NestJS integration endpoint) ────────────────────────────

class VerifyResponse(BaseModel):
    """Response for POST /api/faces/verify.

    Returned to NestJS after liveness check + ArcFace embedding extraction.
    The embedding is a 512-dimensional float vector representing the face.
    NestJS stores/compares this vector via pgvector (<=> Cosine distance).
    """

    is_real: bool = Field(description="True if liveness check passed (or FAS disabled)")
    real_score: float = Field(description="Anti-spoof real-face probability [0.0, 1.0]")
    fake_score: float = Field(description="Anti-spoof fake-face probability [0.0, 1.0]")
    mask_score: float = Field(default=0.0, description="Face mask probability [0.0, 1.0]")
    sunglasses_score: float = Field(default=0.0, description="Sunglasses occlusion probability [0.0, 1.0]")
    embedding: list[float] = Field(description="512-dimensional ArcFace embedding vector")
    bbox: BBox = Field(description="Bounding box of the detected face")
