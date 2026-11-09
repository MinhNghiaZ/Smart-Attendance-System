"""Authentication shared only by the backend and inference service."""
import os
import secrets


def service_key() -> str:
    key = os.environ.get("AI_SERVICE_API_KEY", "")
    if len(key) < 32 or not key.isascii() or any(c.isspace() for c in key):
        raise RuntimeError("AI_SERVICE_API_KEY must contain at least 32 non-whitespace ASCII characters")
    return key


def valid_service_key(candidate: str) -> bool:
    return secrets.compare_digest(candidate.encode("utf-8"), service_key().encode("ascii"))
