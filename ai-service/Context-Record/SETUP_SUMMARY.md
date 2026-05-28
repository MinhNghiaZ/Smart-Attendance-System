# AI Service — Setup Summary

**Project:** Smart Attendance System  
**Service:** Face Recognition AI Microservice  
**Date:** 2026-05-05  
**Stack:** FastAPI · InsightFace · ONNX Runtime · OpenCV · Docker

---

## Overview

Built a standalone AI microservice for face detection and recognition using **InsightFace**
(`buffalo_l` model). The service exposes a REST API consumed by the NestJS backend.
Currently runs on **CPU via ONNX Runtime**, with a clear migration path to GPU.

---

## Architecture

```
Smart-Attendance-System/
├── docker-compose.yml          # Orchestration (volumes, ports, env)
└── ai-service/
    ├── .dockerignore
    ├── Dockerfile
    ├── requirements.txt
    ├── main.py                 # FastAPI entry point + lifespan
    ├── data/
    │   └── embeddings/         # Face embeddings (.npy + .json)
    └── app/
        ├── config.py           # Centralised settings
        ├── face_engine.py      # InsightFace singleton wrapper
        ├── embedding_store.py  # File-based embedding storage
        ├── schemas.py          # Pydantic request/response models
        └── routes/
            └── face.py         # All face API endpoints
```

---

## Files Created / Modified

| File | Purpose |
|------|---------|
| `requirements.txt` | All Python dependencies |
| `Dockerfile` | Container image with build-essential + OpenCV libs |
| `.dockerignore` | Exclude cache/runtime files from build context |
| `docker-compose.yml` | Service orchestration + persistent volumes |
| `main.py` | FastAPI app, CORS middleware, lifespan startup |
| `app/config.py` | Model name, thresholds, paths — easy to change |
| `app/face_engine.py` | InsightFace `FaceAnalysis` singleton |
| `app/embedding_store.py` | Save/load/search embeddings via `.npy` files |
| `app/schemas.py` | Typed Pydantic models for all endpoints |
| `app/routes/face.py` | REST endpoints (register, recognize, detect, list, delete) |
| `data/embeddings/.gitkeep` | Ensures directory is tracked by git |

---

## Dependencies (`requirements.txt`)

```
fastapi
uvicorn[standard]
python-multipart        # image upload via form-data
insightface             # face detection + recognition
onnxruntime             # CPU inference backend
opencv-python-headless  # image processing (no GUI)
numpy<2.0               # insightface compatibility constraint
```

> **GPU migration:** swap `onnxruntime` → `onnxruntime-gpu` and set `CTX_ID = 0` in `config.py`. No other code changes needed.

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/api/faces/register` | Upload photo → extract & save face embedding |
| `POST` | `/api/faces/recognize` | Upload photo → match all faces against DB |
| `POST` | `/api/faces/detect` | Upload photo → return bounding boxes only |
| `GET` | `/api/faces` | List all registered persons |
| `DELETE` | `/api/faces/{person_id}` | Remove a registered person |

### Example: Register Response
```json
{
  "success": true,
  "message": "Registered 'Nguyen Van A' (ID: NV001)",
  "person_id": "NV001"
}
```

### Example: Recognize Response
```json
{
  "total_faces": 1,
  "recognized": [
    {
      "person_id": "NV001",
      "name": "Nguyen Van A",
      "similarity": 0.87,
      "bbox": { "x1": 120, "y1": 80, "x2": 300, "y2": 320 }
    }
  ],
  "unknown_count": 0
}
```

---

## Key Design Decisions

### Model: `buffalo_l`
- High accuracy (ResNet50 backbone, 512-d embeddings)
- ~326 MB — downloaded on first run, cached in Docker volume
- Alternative: `buffalo_sc` (16 MB, faster but less accurate)

### Singleton Engine
InsightFace loads the ~326 MB model **once at startup** via FastAPI's `lifespan`
event, not on each request.

### File-based Embedding Storage
Each person stored as:
- `data/embeddings/{person_id}.npy` — 512-d float32 vector
- `data/embeddings/{person_id}.json` — metadata (name, registered_at)

All embeddings cached in-memory for fast cosine similarity lookup.  
Easily replaceable with a vector DB (Milvus, Pinecone) without changing the API layer.

### Similarity Threshold
Configurable via environment variable `SIMILARITY_THRESHOLD` (default: `0.4`).
Cosine similarity range: `-1.0` (opposite) to `1.0` (identical).

---

## Docker Setup

### Dockerfile challenges resolved
1. `libgl1-mesa-glx` → renamed to `libgl1` in newer Debian (Trixie)
2. Missing `g++` → added `build-essential` for InsightFace's Cython extension

### Final Dockerfile
```dockerfile
FROM python:3.10-slim

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        build-essential \
        libgl1 \
        libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN mkdir -p data/embeddings
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### Volumes (docker-compose.yml)
```yaml
volumes:
  - ./ai-service/data:/app/data          # persist embeddings
  - insightface-models:/root/.insightface # cache model (no re-download)
```

---

## How to Run

```bash
# Start the service (first run downloads buffalo_l ~326MB)
docker compose up --build

# Stop
docker compose down

# Start without rebuild (subsequent runs)
docker compose up
```

### Access Points
| URL | Description |
|-----|-------------|
| `http://localhost:8000/health` | Health check |
| `http://localhost:8000/docs` | Swagger UI (interactive API docs) |
| `http://localhost:8000/openapi.json` | OpenAPI spec |

---

## Verified Working

- ✅ Docker image builds successfully
- ✅ `buffalo_l` model downloads and loads on startup
- ✅ `GET /health` → `{"status": "ok", "model": "insightface"}`
- ✅ All 6 endpoints registered in OpenAPI spec
- ✅ Swagger UI accessible at `/docs`
- ✅ CORS enabled for Next.js frontend and NestJS backend

---

## GPU Migration (When Ready)

Only 2 lines to change:

```diff
# requirements.txt
-onnxruntime
+onnxruntime-gpu

# app/config.py
-CTX_ID: int = -1   # CPU
+CTX_ID: int = 0    # first GPU
```

Then rebuild: `docker compose up --build`
