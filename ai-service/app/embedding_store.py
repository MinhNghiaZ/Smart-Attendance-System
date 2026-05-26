"""
File-based embedding storage.

Each person is stored as:
  data/embeddings/{person_id}.npy   — 512-d float32 vector
  data/embeddings/{person_id}.json  — metadata (name, registered_at)

All embeddings are cached in memory after first load for fast lookup.
"""

import json
import time
from pathlib import Path

import numpy as np

from app import config
from app.face_engine import compare

# ──────────────────────────────────────────────
# In-memory cache:  person_id -> {name, embedding, registered_at}
# ──────────────────────────────────────────────
_cache: dict[str, dict] = {}
_loaded: bool = False


def _meta_path(person_id: str) -> Path:
    return config.EMBEDDINGS_DIR / f"{person_id}.json"


def _emb_path(person_id: str) -> Path:
    return config.EMBEDDINGS_DIR / f"{person_id}.npy"


# ──────────────────────────────────────────────
# Load / Save
# ──────────────────────────────────────────────

def load_all() -> int:
    """Load every saved embedding into the in-memory cache. Returns count."""
    global _loaded
    _cache.clear()

    for npy_file in config.EMBEDDINGS_DIR.glob("*.npy"):
        person_id = npy_file.stem
        meta_file = _meta_path(person_id)
        if not meta_file.exists():
            continue

        embedding = np.load(str(npy_file))
        with open(meta_file, "r", encoding="utf-8") as f:
            meta = json.load(f)

        _cache[person_id] = {
            "name": meta["name"],
            "embedding": embedding,
            "registered_at": meta.get("registered_at", ""),
        }

    _loaded = True
    print(f"[EmbeddingStore] Loaded {len(_cache)} embeddings from disk")
    return len(_cache)


def save_embedding(person_id: str, name: str, embedding: np.ndarray) -> None:
    """Persist one embedding to disk and update the cache."""
    np.save(str(_emb_path(person_id)), embedding)

    meta = {
        "person_id": person_id,
        "name": name,
        "registered_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }
    with open(_meta_path(person_id), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    _cache[person_id] = {
        "name": name,
        "embedding": embedding,
        "registered_at": meta["registered_at"],
    }


def delete_embedding(person_id: str) -> bool:
    """Delete an embedding from disk and cache. Returns True if existed."""
    removed = person_id in _cache
    _cache.pop(person_id, None)

    npy = _emb_path(person_id)
    meta = _meta_path(person_id)
    if npy.exists():
        npy.unlink()
    if meta.exists():
        meta.unlink()

    return removed


# ──────────────────────────────────────────────
# Lookup
# ──────────────────────────────────────────────

def find_match(
    query_embedding: np.ndarray,
    threshold: float | None = None,
) -> dict | None:
    """
    Find the best matching person for a query embedding.
    Returns {person_id, name, similarity} or None if below threshold.
    """
    if not _loaded:
        load_all()

    if threshold is None:
        threshold = config.SIMILARITY_THRESHOLD

    best_id: str | None = None
    best_sim: float = -1.0

    for person_id, data in _cache.items():
        sim = compare(query_embedding, data["embedding"])
        if sim > best_sim:
            best_sim = sim
            best_id = person_id

    if best_id is None or best_sim < threshold:
        return None

    return {
        "person_id": best_id,
        "name": _cache[best_id]["name"],
        "similarity": round(best_sim, 4),
    }


def list_all() -> list[dict]:
    """Return metadata for every registered person (no embeddings)."""
    if not _loaded:
        load_all()

    return [
        {
            "person_id": pid,
            "name": data["name"],
            "registered_at": data.get("registered_at", ""),
        }
        for pid, data in _cache.items()
    ]
