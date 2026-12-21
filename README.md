> 🌐 Language: **English** | [Tiếng Việt](README.vi.md)

# Smart Attendance System

[![CI](https://github.com/MinhNghiaZ/Smart-Attendance-System/actions/workflows/ci.yml/badge.svg)](https://github.com/MinhNghiaZ/Smart-Attendance-System/actions/workflows/ci.yml)

**Smart Attendance System** is an adaptive multi-factor university attendance platform developed at Eastern International University (EIU) for students, lecturers, and administrators. It combines campus IP/CIDR verification, PostGIS GPS geofencing, stateless biometric face verification (liveness, mask detection, ArcFace 512-d embeddings), asynchronous BullMQ processing, and real-time Server-Sent Events (SSE).

This repository is packaged with standardized bilingual documentation (`EN` / `VI`) for **v1.0 handover and Phase 2 continuation**. Start with the [Handover Guide](docs/HANDOVER.md) and [Phase-2 Roadmap](docs/ROADMAP.md) if you are taking over the project.

---

## System Architecture

```mermaid
flowchart LR
    Client["Student Mobile PWA /<br/>Lecturer & Admin Web"] -->|HTTPS / Cookie Auth| Proxy["Nginx + Cloudflare<br/>(Real IP + SSE Unbuffered)"]
    Proxy --> FE["attendance-frontend<br/>Next.js 16 (:3000)<br/>/api/* Rewrite Proxy"]
    FE -->|REST + SSE| BE["attendance-backend<br/>NestJS 11 + Prisma 7 (:3001)"]
    BE -->|Queues / Locks /<br/>SSE PubSub / Cache| Redis["attendance-redis<br/>Redis 7 Alpine (:6379)"]
    BE -->|PostGIS + pgvector<br/>17 UUIDv7 Tables| DB["vector-geo-db<br/>PostgreSQL 18 (:5432)"]
    BE -->|inference-net<br/>X-AI-Service-Key| AI["smart-attendance-ai<br/>FastAPI + ONNX CPU (:8000)"]
```

| Service | Container | Stack | Default Port | Network |
| --- | --- | --- | --- | --- |
| [`frontend/`](frontend/README.md) | `attendance-frontend` | Next.js 16 (App Router, standalone, Turbopack), React 19, Tailwind CSS v4, `next-intl` (`vi`/`en`), Zustand, TanStack Query, ExcelJS, MediaPipe BlazeFace | `3000` (proxies `/api/*` → backend) | `internal-net` |
| [`backend/`](backend/README.md) | `attendance-backend` | NestJS 11, Prisma 7 (`prisma-client`, `cjs`), BullMQ (`smart-attendance`, concurrency `2`), `nestjs-i18n` (fallback `vi`), Swagger `/api/docs`, Helmet | `3001` | `internal-net`, `inference-net` |
| [`ai-service/`](ai-service/README.md) | `smart-attendance-ai` | FastAPI (Python 3.10), ONNX Runtime CPU, InsightFace `buffalo_l` (`detection`, `recognition`), `MiniFASNetV2.onnx`, `mask_detector.onnx` (MobileNetV2), `run_in_threadpool` | `8000` *(internal only; `127.0.0.1:8000` in dev override)* | `inference-net` |
| Database | `vector-geo-db` | PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3 (custom Dockerfile), native `uuidv7()` PKs | `5432` | `internal-net` |
| Queue & Pub/Sub | `attendance-redis` | Redis 7 Alpine (`--requirepass`), BullMQ, JWT blacklist, 2FA OTPs, distributed cron locks, config cache, SSE channel `smart-attendance:attendance:events` | `6379` | `internal-net` |

## Key Capabilities

- **Adaptive 3-Layer Check-In:**
  1. **Layer 1 — Strict Campus Network/IP:** Matches extracted client IP against active `allowed_network` CIDR ranges (Redis-cached). Off-campus IPs are rejected (`IP_NOT_ALLOWED`).
  2. **Layer 2 — PostGIS GPS Geofencing (Soft Warning):** Uses `ST_DWithin` server-side (room coordinates/radius are never exposed to clients). If IP and face match but GPS drifts outside radius or times out indoors, the record is accepted with `[WARNING] OUT_OF_RANGE` (`2/3` layers) and client guidance (`LocationGuideModal`).
  3. **Layer 3 — Biometric Verification:** Client crops 1:1 via MediaPipe BlazeFace with `VirtualCameraGuard` → stateless FastAPI runs SCRFD `640×640`, dominant foreground face filter (`>= 2.5×`), `FACE_TOO_CLOSE` (`>= 0.85`), 5-point frontal check, MobileNetV2 mask scoring (`th = 0.95`), MiniFASNetV2 liveness (`th = 0.45`), and ArcFace 512-d embedding → NestJS transforms via `OrthogonalTransformService` (`matrix_v1.bin`) and verifies 1:1 via pgvector cosine distance (`<=>`, DB threshold `0.70`, code fallback `0.65`).
- **Zero-Friction Auto-Registration & Face Review Queue:** First check-in with `face_embedding IS NULL` auto-enrolls after passing liveness, mask, and frontal checks. Repeated mismatches (`attempt >= 2`) support `isReRegistration=true` (`PENDING_FACE_REVIEW`) routed via SSE to the lecturer's `FaceReviewQueueModal`.
- **Roles & Workflows:**
  - **Student (Mobile PWA):** Check-in, face registration, daily schedule, attendance history, dispute submission, real-time SSE feedback (with polling fallback).
  - **Lecturer (Desktop):** Live SSE attendance dashboard, session validation toggles & configurable windows, manual overrides preserving historical error tags, pending face reviews, weekly timetable (reschedule/cancel/makeup), dispute approval (`excused`), Excel student import & client-side ExcelJS export.
  - **Admin (Desktop):** Master data CRUD (users, subjects, semesters, PostGIS rooms, CIDR networks, class sections/schedules), global dashboard, and audit logs.
- **Security & Automation:** `HttpOnly` JWT cookies (`access_token` / `refresh_token`) with refresh rotation and Redis blacklist, optional Email 2FA & Google OAuth, `AES-256-GCM` encrypted images on disk, `X-AI-Service-Key` internal authentication, and 4 Redis-locked cron jobs (session generation, status sync, attendance finalization, and closed-semester encrypted photo cleanup).
- **Note on Sunglasses Check:** The sunglasses occlusion heuristic was **removed on 2026-11-18** from AI, backend, and frontend after field pilot testing showed false positives on clear prescription eyewear.

## Quick Start

### Option A — Full Stack with Docker Compose

Requires Docker Engine 24+ and Docker Compose v2. Internet access is needed on the first build/start to pull packages and download InsightFace `buffalo_l` (~300 MB) into the `insightface-models` volume.

1. Copy environment templates and generate/sync the shared AI service key:

   ```sh
   cp backend/.env.example backend/.env
   cp ai-service/.env.example ai-service/.env
   python scripts/setup_ai_service_key.py
   ```

2. Fill in required variables in `backend/.env`:
   - `JWT_SECRET` and `JWT_REFRESH_SECRET` (distinct, ≥ 32 chars each)
   - `BIOMETRIC_ENCRYPTION_KEY` (64 hex chars = 32 bytes)
   - `EMBEDDING_TRANSFORM_SECRET` (≥ 32 chars)
   - `REDIS_PASSWORD` (strong password for Redis & backend)
   - `ALLOWED_ORIGIN` (e.g., `http://localhost:3000` locally or your HTTPS domain)
   - Optional SMTP settings for 2FA and password-reset emails

3. Build and start all 5 containers:

   ```sh
   docker compose up --build -d
   docker compose logs -f backend ai-service
   ```

4. Open **http://localhost:3000** (Swagger API docs: **http://localhost:3001/api/docs**). On first boot with an empty database, `backend/docker-entrypoint.sh` runs `prisma migrate deploy` and seeds demo data.

> [!CAUTION]
> The base `docker-compose.yml` publishes host ports `3001`, `5432`, and `6379` for convenience. For production deployment, **firewall or remove those host port bindings** and change default seeded passwords (`SeedPass@2025`). See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

### Option B — Hybrid Local Development (Hot-Reload)

Requires **Node.js 22.12+**. Keep DB, Redis, and AI running in Docker while running backend and frontend on your host:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service
```

This override exposes the AI service on `127.0.0.1:8000` only. Set `DATABASE_URL`, `REDIS_HOST=localhost`, and `AI_SERVICE_URL=http://localhost:8000` in `backend/.env`.

```sh
# Terminal 1 — Backend (http://localhost:3001)
cd backend
npm ci
npx prisma generate
npx prisma migrate dev
npx prisma db seed
npm run start:dev

# Terminal 2 — Frontend (http://localhost:3000)
cd frontend
npm ci
npm run dev
```

## Testing & CI

[GitHub Actions CI](.github/workflows/ci.yml) runs on push to `main`, pull requests, and manual dispatch across 4 jobs: Backend Jest + Nest build, Frontend Vitest + Next build, Playwright visual/camera regressions, and AI Service `unittest` (with `requirements-test.txt` and mocked InsightFace).

```sh
# Backend unit tests & build
cd backend && node node_modules/jest/bin/jest.js --runInBand && npm run build

# Backend E2E (requires live PostgreSQL 18 + Redis 7 with seeded data)
cd backend && npm run test:e2e

# Frontend unit tests, build & CI visual/camera specs
cd frontend && npm test && npm run build
npx playwright test e2e/checkin-result.visual.spec.ts e2e/checkin-camera.visual.spec.ts

# AI service unit tests (use a separate Python 3.13 or 3.10 venv)
cd ai-service && python -m pip install -r requirements-test.txt && python -m unittest discover -s tests -v
```

**Verified HEAD Baseline:** `770` core automated tests (`555` Backend Jest at `83.48%` lines, `72` live DB/Redis E2E, `115` Frontend Vitest, `28` AI unittest specs — 3 local-photo tests skip without `ai-service/data/`) + `26` Playwright CI visual/camera test cases. Full test, benchmark, simulation, and pilot figures are in [`docs/testing/TEST_REPORT.md`](docs/testing/TEST_REPORT.md).

## Documentation Index

| Topic | English | Tiếng Việt |
| --- | --- | --- |
| Overview & Quick Start | [`README.md`](README.md) | [`README.vi.md`](README.vi.md) |
| **Handover Guide (Start Here)** | [`docs/HANDOVER.md`](docs/HANDOVER.md) | [`docs/vi/HANDOVER.md`](docs/vi/HANDOVER.md) |
| **Deployment & Operations Runbook** | [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | [`docs/vi/DEPLOYMENT.md`](docs/vi/DEPLOYMENT.md) |
| **Phase-2 Roadmap** | [`docs/ROADMAP.md`](docs/ROADMAP.md) | [`docs/vi/ROADMAP.md`](docs/vi/ROADMAP.md) |
| System Architecture | [`docs/architecture/architecture.md`](docs/architecture/architecture.md) | [`docs/vi/architecture.md`](docs/vi/architecture.md) |
| Security Plan & Threat Model | [`docs/architecture/security_plan.md`](docs/architecture/security_plan.md) | [`docs/vi/security_plan.md`](docs/vi/security_plan.md) |
| Local Data & AI Security Boundary | [`docs/architecture/local-data-and-ai-security.md`](docs/architecture/local-data-and-ai-security.md) | [`docs/vi/local-data-and-ai-security.md`](docs/vi/local-data-and-ai-security.md) |
| API Specification (REST + SSE + AI) | [`docs/api/api_design.md`](docs/api/api_design.md) | [`docs/vi/api_design.md`](docs/vi/api_design.md) |
| Test, Benchmark & Pilot Report | [`docs/testing/TEST_REPORT.md`](docs/testing/TEST_REPORT.md) | [`docs/vi/TEST_REPORT.md`](docs/vi/TEST_REPORT.md) |
| Quality Gates & Business Rules | [`docs/testing/quality-gates.md`](docs/testing/quality-gates.md) | [`docs/vi/quality-gates.md`](docs/vi/quality-gates.md) |
| 600-Student Full-AI Simulation | [`docs/testing/LIVE_SIMULATION_REPORT.md`](docs/testing/LIVE_SIMULATION_REPORT.md) | [`docs/vi/LIVE_SIMULATION_REPORT.md`](docs/vi/LIVE_SIMULATION_REPORT.md) |
| Backend Service Guide | [`backend/README.md`](backend/README.md) | [`docs/vi/services/backend.md`](docs/vi/services/backend.md) |
| Frontend Service Guide | [`frontend/README.md`](frontend/README.md) | [`docs/vi/services/frontend.md`](docs/vi/services/frontend.md) |
| AI Service Guide | [`ai-service/README.md`](ai-service/README.md) | [`docs/vi/services/ai-service.md`](docs/vi/services/ai-service.md) |
| UI Copy Glossary (VI ↔ EN) | [`docs/ui-copy-guidelines.md`](docs/ui-copy-guidelines.md) | [`docs/ui-copy-guidelines.md`](docs/ui-copy-guidelines.md) |
| Coding Agent Guidelines | [`AGENTS.md`](AGENTS.md) | — |
| Archived Historical Records | [`docs/archive/README.md`](docs/archive/README.md) | [`docs/archive/README.md`](docs/archive/README.md) |

## Contributors (EIU Capstone v1.0)

- **Team:** Tran Minh Nghia, Do Nguyen Quang Hung, Trinh Nguyen Huy Hoang
- **Supervisor:** MSc. Ha Minh Ngoc — School of Computing and Information Technology, Eastern International University (EIU)
