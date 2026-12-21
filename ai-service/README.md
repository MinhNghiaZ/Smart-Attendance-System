> 🌐 Language: **English** | [Tiếng Việt](../docs/vi/services/ai-service.md)

# AI Inference Service (`smart-attendance-ai`)

Stateless FastAPI + ONNX Runtime CPU microservice responsible solely for face detection, frontal/proximity checks, mask scoring, anti-spoofing liveness detection, and 512-dimensional ArcFace feature extraction. **No biometric data, images, or embeddings are stored on disk or in a database by this service.** All identity management, orthogonal embedding transformation, and pgvector matching belong to `backend/`.

## Active API Contract

| Method | Path | Auth | Limit / Notes |
| --- | --- | --- | --- |
| `GET` | `/health` | None (internal network) | Returns loaded engine status (`model`, `antispoof`, `mask_detector`). |
| `POST` | `/api/faces/verify` | Header `X-AI-Service-Key` | `multipart/form-data` field `file` (max **5 MB**). Authenticated before multipart parsing. Legacy register/recognize/detect/list/delete endpoints were removed. |

### `POST /api/faces/verify` Pipeline & Error Codes

CPU-bound ONNX inference executes inside FastAPI's `run_in_threadpool` so `/health` probes and concurrent multipart uploads never block the event loop.

1. **Detection & Alignment (`app/face_engine.py`):** InsightFace `buffalo_l` pruned via `allowed_modules=["detection", "recognition"]` (SCRFD `640×640` + ArcFace ResNet-50 512-d). Applies PIL EXIF auto-rotation, 30% border-replicate close-up retry, 90°/270° rotation fallback, dominant foreground face filter (`primary_area >= 2.5 × secondary_area` ignores distant background classmates), and 25% border padding for close/edge faces so MiniFASNetV2 receives full context.
   - `400 NO_FACE_DETECTED` — no face found
   - `400 MULTIPLE_FACES_DETECTED` — ≥ 2 comparable-size faces
   - `400 FACE_TOO_CLOSE` — face width or height `>= 85%` of original frame
   - `400 FACE_NOT_FRONTAL` — failed 5-point landmark frontal check (`app/face_orientation.py`)
2. **Mask Detection (`app/mask_engine.py`):** `models/mask_detector.onnx` (MobileNetV2, `224×224`, SHA-256 verified at startup against `config.MASK_MODEL_SHA256`). Enabled by `MASK_DETECTION_ENABLED=true`.
3. **Anti-Spoofing Liveness (`app/antispoof_engine.py`):** `models/MiniFASNetV2.onnx` (`80×80`, `2.7×` crop scale, default `FAS_THRESHOLD=0.45`). Enabled by `FAS_ENABLED=true`.
   - If `is_real == False` **and** `mask_score >= 0.95` → `400 MASK_DETECTED` (actionable prompt prioritized over spoof error).
   - Otherwise if `is_real == False` → `403 SPOOF_DETECTED`.
4. **Embedding Return (`200 OK`):** Returns `{ is_real, real_score, fake_score, mask_score, embedding[512], bbox }`.
5. **Other errors:** `401 Unauthorized` (bad/missing key), `413` (> 5 MB), `422` (missing `file`), `500` (transient fault — retryable by BullMQ), `503` (key misconfigured).

> [!NOTE]
> The **sunglasses occlusion heuristic was removed on 2026-11-18** after Pilot Session 3 showed false positives on clear prescription eyewear. Do not re-enable it without glare-aware evaluation (see [`docs/ROADMAP.md`](../docs/ROADMAP.md)).

## Model Weights & Persistence

| Model | Location | Size / Source |
| --- | --- | --- |
| `MiniFASNetV2.onnx` | `ai-service/models/MiniFASNetV2.onnx` | ~1.7 MB — **committed in repo** (not auto-downloaded) |
| `mask_detector.onnx` | `ai-service/models/mask_detector.onnx` | ~9.6 MB — **committed in repo** (SHA-256 checked on startup) |
| InsightFace `buffalo_l` | Docker volume `insightface-models` → `/root/.insightface/models/buffalo_l` | ~300 MB — auto-downloaded on first boot if online |

If deploying to an **offline server**, copy a pre-downloaded `buffalo_l` folder into the running volume:

```sh
docker cp ./buffalo_l smart-attendance-ai:/root/.insightface/models/
docker compose restart ai-service
```

## Configuration (`ai-service/.env` & env vars)

Copy from [`ai-service/.env.example`](.env.example) and synchronize `AI_SERVICE_API_KEY` with `backend/.env`:

```sh
python scripts/setup_ai_service_key.py
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_SERVICE_API_KEY` | *(required, ≥ 32 chars)* | Must match `backend/.env`; service refuses to start if missing/invalid |
| `FAS_ENABLED` / `FAS_THRESHOLD` | `true` / `0.45` | Toggle & threshold for MiniFASNetV2 |
| `MASK_DETECTION_ENABLED` | `true` | Toggle MobileNetV2 mask scoring |
| `SIMILARITY_THRESHOLD` | `0.65` | Informational constant (actual matching threshold lives in backend DB) |
| `ORT_INTRA_OP_NUM_THREADS` | `0` | ONNX Runtime thread setting (`0` = auto) |
| `UVICORN_WORKERS` | `1` | Container worker count (`Dockerfile` CMD) |

## Running & Testing

```sh
# Docker full stack (AI is NOT published on host — backend reaches http://ai-service:8000)
docker compose up --build -d

# Docker dev override (binds 127.0.0.1:8000 for host backend)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service

# Local direct run (Python 3.10 recommended; InsightFace requires C++ build tools)
cd ai-service
pip install -r requirements.txt
uvicorn main:app --env-file .env --reload --host 127.0.0.1 --port 8000

# Unit tests (CI uses Python 3.13 + pinned requirements-test.txt; InsightFace mocked)
cd ai-service
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

Three optional local-photo tests skip automatically when `ai-service/data/` is absent (gitignored). Direct benchmark scripts (`benchmark.py`, `run_concurrency_benchmark.py`) require `AI_SERVICE_API_KEY` exported in the shell environment — never pass keys as CLI arguments or commit them into reports.
