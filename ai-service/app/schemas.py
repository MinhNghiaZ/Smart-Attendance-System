"""Pydantic response / request schemas."""

from pydantic import BaseModel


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
