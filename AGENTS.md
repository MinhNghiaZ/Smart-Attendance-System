# AGENTS.md

Smart Attendance System — three-service monorepo: student/lecturer/admin adaptive multi-factor face-check-in platform (EIU Capstone v1.0). See `.agents/AGENTS.md` for architecture rules (security-first, TDD, layering) and [`docs/HANDOVER.md`](docs/HANDOVER.md) / [`docs/architecture/architecture.md`](docs/architecture/architecture.md) for current system facts.

## Layout & ports

| Service | Path | Stack | Port |
| --- | --- | --- | --- |
| Frontend | `frontend/` | Next.js 16 (App Router, standalone, Turbopack), Tailwind v4, `next-intl` | 3000 |
| Backend | `backend/` | NestJS 11, Prisma 7, BullMQ, `nestjs-i18n` | 3001 |
| AI service | `ai-service/` | FastAPI, InsightFace `buffalo_l` (`detection`, `recognition`), `MiniFASNetV2.onnx`, `mask_detector.onnx` | 8000 *(internal only)* |

- Root `package.json`/`package-lock.json` only pin BullMQ deps — no scripts. All commands run from the service directories.
- Active documentation lives in `README.md`, `README.vi.md`, service READMEs, and `docs/` (`HANDOVER.md`, `DEPLOYMENT.md`, `ROADMAP.md`, `architecture/`, `api/`, `testing/`, `vi/`). Historical logs and legacy August 2026 benchmarks live in `docs/archive/` — do not treat archived files as current specs.

## Commands

Backend (`backend/`):
- Dev: `npm run start:dev` (watch). Build: `npm run build`. Lint: `npm run lint` (eslint with `--fix`).
- Unit tests: `node node_modules/jest/bin/jest.js --runInBand` (matches CI; `npm test` runs jest, no DB needed).
- E2E: `npm run test:e2e` — REQUIRES live Postgres 18 + Redis 7 with seeded data. Seeded login: `admin` / `SeedPass@2025`. Throttle limits are auto-raised by `test/jest-e2e-setup.ts`.
- Prisma: `npx prisma migrate dev`, `npx prisma db seed`, `npx prisma generate` — config lives in `prisma.config.ts` (Prisma 7, `dotenv` loaded there). The generated client is committed at `src/generated/prisma`; run `prisma generate` after any schema change.

Frontend (`frontend/`):
- Dev: `npm run dev` (Turbopack with dev file-system cache). Lint: `npm run lint`. Build: `npm run build`.
- Unit tests: `npm test` (Vitest).
- E2E/Visual: `npx playwright test e2e/checkin-result.visual.spec.ts e2e/checkin-camera.visual.spec.ts` (CI fixtures; no DB/AI needed; run after `npm run build`). Full 3-role E2E: `npx playwright test e2e/full-roles-ui.spec.ts` (requires live backend + seeded DB).

AI service (`ai-service/`):
- Local run: `uvicorn main:app --env-file .env --reload --host 127.0.0.1 --port 8000` from a Python 3.10 venv (InsightFace requires C++ build tools). Swagger at `/docs`, health at `/health`. `models/MiniFASNetV2.onnx` and `models/mask_detector.onnx` are committed in `ai-service/models/`; InsightFace `buffalo_l` auto-downloads on first start.
- Unit tests: `python -m pip install -r requirements-test.txt && python -m unittest discover -s tests -v` (InsightFace mocked; 3 local-photo tests skip without `ai-service/data/`).

## Infra / Docker

- Root `docker-compose.yml` runs all 5 services: `db` (PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3), `redis` (Redis 7 Alpine), `ai-service` (not published on host; `inference-net` only), `backend` (3001), `frontend` (3000). On first boot with an empty DB, `backend/docker-entrypoint.sh` runs `prisma migrate deploy` and seeds demo data.
- Dev override: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service` exposes AI on `127.0.0.1:8000` only.
- Env setup: copy `backend/.env.example` → `backend/.env` and `ai-service/.env.example` → `ai-service/.env`, then run `python scripts/setup_ai_service_key.py` to synchronize `AI_SERVICE_API_KEY`. `JWT_SECRET` and `JWT_REFRESH_SECRET` must be ≥32 chars and differ; `BIOMETRIC_ENCRYPTION_KEY` must be 64 hex chars; `EMBEDDING_TRANSFORM_SECRET` must be ≥32 chars.

## Prisma gotchas (backend)

- Prisma 7: schema has NO `url`; it lives in `prisma.config.ts`. Provider is `prisma-client` with `moduleFormat: "cjs"` — do not change.
- `Unsupported("vector(512)")` (face embeddings) and `Unsupported("geography(Point,4326)")` (room location, student location) are omitted from generated types. Reads need `$queryRaw`, and writes to NOT-NULL geography columns (`room.location`, `attendance_details.student_location`) fail via Prisma Client — use `$executeRaw`.
- All PKs use native `uuidv7()` — requires PostgreSQL 18. Use `@IsUUID()`, not `@IsUUID(4)`, in DTOs. Migration SQL carries hand-added CHECK constraints, GiST/HNSW indexes, and extensions; preserve them when editing migrations.

## Architecture facts an agent will otherwise get wrong

- Global guard order in `backend/src/app.module.ts`: `ThrottlerGuard` → `JwtAuthGuard` → `RolesGuard`. Check `@Public()` decorator in `src/auth`.
- JWT lives in `HttpOnly` cookies (`access_token`/`refresh_token`); frontend axios client (`src/lib/api-client.ts`) uses `withCredentials`, base `NEXT_PUBLIC_API_URL` (`/api`, proxied by Next.js to `BACKEND_URL`), with auto-refresh and redirect on 401/403.
- Frontend auth/role proxy is `frontend/src/proxy.ts` (Next.js 16 convention, exports `proxy as middleware`); guards `/admin`, `/lecturer`, `/student` by cookie presence and role prefix redirect — authoritative RBAC lives in NestJS guards.
- All client input is untrusted: GPS geofencing and face-match thresholds are validated server-side only; client never receives room coordinates/radius. Student ID comes from the JWT (`req.user.sub`), never the request body.
- Adaptive check-in policy: Layer 1 (Campus IP/CIDR) is strict (`IP_NOT_ALLOWED`); Layer 2 (GPS) is a **soft warning** (`[WARNING] OUT_OF_RANGE`) when IP + Face pass; sunglasses detection was **removed on 2026-11-18**.
- `OrthogonalTransformService` lives at `backend/src/common/crypto/orthogonal-transform.service.ts` (`matrix_v1.bin`). `system_configurations` currently has no HTTP CRUD controller (DB/seed-managed).
- Frontend conventions: route groups `(desktop)/admin`, `(desktop)/lecturer`, `(mobile)/student`; per-route `_components/`, `_types/`, `_utils/`, `_hooks/` folders.
- i18n: backend `nestjs-i18n` fallback `vi` (`src/i18n/{en,vi}`); frontend `next-intl` via `./src/i18n/request.ts`, locale read from `NEXT_LOCALE` cookie.
- Realtime check-in uses SSE over Redis pub/sub: `AttendanceEventRelay` publishes BullMQ outcomes to channel `smart-attendance:attendance:events`; `AttendanceRealtimeService` fans out to `GET /attendance/jobs/:jobId/events` (student) and `GET /attendance/sessions/:sessionId/live` (lecturer). `GET /attendance/jobs/:jobId/status` stays as polling fallback.
- Face images are cropped 1:1 client-side (MediaPipe BlazeFace + `VirtualCameraGuard`); Excel reports are generated client-side with ExcelJS.
