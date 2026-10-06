# AGENTS.md

Smart Attendance System — three-service monorepo: student/lecturer/admin face-check-in platform (EIU capstone). See `.agents/AGENTS.md` for the architecture rules (security-first, TDD, layering) and `docs/architecture/architecture.md` (Vietnamese) for UI/structure details.

## Layout & ports

| Service | Path | Stack | Port |
|---|---|---|---|
| Frontend | `frontend/` | Next.js 16 (App Router), Tailwind v4, next-intl | 3000 |
| Backend | `backend/` | NestJS 11, Prisma 7, BullMQ, i18n | 3001 |
| AI service | `ai-service/` | FastAPI, InsightFace, MiniFASNetV2 (ONNX) | 8000 |

- Root `package.json`/`package-lock.json` only pin BullMQ deps — no scripts. All commands run from the service directories.
- `docs/` holds the real design docs: `docs/master_plan.md` (implementation plan), `docs/api/api_design.md`, `docs/architecture/security_plan.md`.
- Frontend READMEs are `create-next-app` boilerplate — don't trust them for project facts.

## Commands

Backend (`backend/`):
- Dev: `npm run start:dev` (watch). Build: `npm run build`. Lint: `npm run lint` (eslint with `--fix`).
- Unit tests: `npm test` (jest, `rootDir: src`, no DB needed).
- E2E: `npm run test:e2e` — REQUIRES live Postgres + Redis with seeded data (see Infra). Seeded login: `admin` / `SeedPass@2025`. Throttle limits are auto-raised by `test/jest-e2e-setup.ts`.
- Prisma: `npx prisma migrate dev`, `npx prisma db seed`, `npx prisma generate` — config lives in `prisma.config.ts` (Prisma 7, `dotenv` loaded there). The generated client is committed at `src/generated/prisma`; run `prisma generate` after any schema change.

Frontend (`frontend/`): `npm run dev` (uses Turbopack with dev file-system cache), `npm run lint`, `npm run build`. No test framework.

AI service (`ai-service/`): `uvicorn main:app --reload --host 0.0.0.0 --port 8000` from a venv (`.venv/`, see `ai_service_commands.md`; requires a C++ compiler for InsightFace, Python 3.10 recommended). Swagger at `/docs`, health at `/health`. No tests. `models/MiniFASNetV2.onnx` must exist (it is not auto-downloaded).

## Infra / Docker

- Root `docker-compose.yml` (**unified — all 5 services**): db (PostgreSQL 18 + PostGIS + pgvector), redis, ai-service (port 8000), backend (NestJS, port 3001), frontend (Next.js, port 3000). On first boot the backend entrypoint auto-runs `prisma migrate deploy` and seeds the DB if empty.
- `backend/docker/docker-compose.yml`: Kept for **local dev only** (infra-only stack: Postgres + Redis). Use when coding on the host machine with `npm run start:dev` / `npm run dev` for hot-reload.
- To run backend + tests locally (dev workflow): `docker compose up -d db redis ai-service` from root (or `docker compose up -d` from `backend/docker/`), then `npx prisma migrate dev` + `npx prisma db seed`.
- Full stack deploy (one command): `docker compose up --build -d` from root.
- `backend/.env` (gitignored) is required and validated at startup (class-validator). Copy `backend/.env.example`; JWT secrets must be ≥32 chars and differ; `REDIS_PASSWORD` must match the compose Redis password; `ALLOWED_ORIGIN` = frontend origin (use server IP in Docker deploy); `AI_SERVICE_URL` = `http://localhost:8000` locally, `http://ai-service:8000` in Docker.

## Prisma gotchas (backend)

- Prisma 7: schema has NO `url`; it's in `prisma.config.ts`. Provider is `prisma-client` with `moduleFormat: "cjs"` — do not change.
- `Unsupported("vector(512)")` (face embeddings) and `Unsupported("geography(Point,4326)")` (room location, student location) are omitted from generated types. Reads need `$queryRaw`, and writes to NOT-NULL geography columns (`room.location`, `attendance_details.student_location`) fail via the Prisma client — use `$executeRaw` (mirror the seed).
- All PKs use native `uuidv7()` — requires PostgreSQL 18. Migration SQL carries hand-added CHECK constraints, GiST/HNSW indexes, and extensions; keep them when editing migrations.

## Architecture facts an agent will otherwise get wrong

- Global guard order in `app.module.ts` is Throttler → JwtAuth → RolesGuard. Most controllers are behind auth; check `@Public()` decorator support in `src/auth`.
- JWT lives in `HttpOnly` cookies (`access_token`/`refresh_token`); frontend axios client (`src/lib/api-client.ts`) uses `withCredentials`, base `NEXT_PUBLIC_API_URL`, auto-redirects on 401/403.
- Frontend middleware (`src/middleware.ts`) guards `/admin`, `/lecturer`, `/student` by cookie presence — role checks happen inside the app.
- All client input is untrusted: GPS geofencing and face-match thresholds are validated server-side only; client never receives room coordinates/radius. Student ID comes from the JWT, never the request body.
- Frontend conventions: route groups `(desktop)/admin`, `(desktop)/lecturer`, `(mobile)/student`; per-route `_components/`, `_types/`, `_utils/`, `_hooks/` folders (underscore prefix keeps them out of the router). Most screens still use mock data.
- i18n: backend `nestjs-i18n` fallback `vi` (`src/i18n/en`, `src/i18n/vi`); frontend `next-intl` via `./src/i18n/request.ts`, locale read from `NEXT_LOCALE` cookie.
- Realtime check-in results use SSE over Redis pub/sub: `AttendanceEventRelay` publishes BullMQ outcomes to channel `smart-attendance:attendance:events`; `AttendanceRealtimeService` fans out to `GET /attendance/jobs/:jobId/events` (student) and `GET /attendance/sessions/:sessionId/live` (lecturer). Existing `GET /attendance/jobs/:jobId/status` stays as the student polling fallback.
- Face images are uploaded as `multipart/form-data` (client crops to 1:1 first); Excel exports are generated client-side with ExcelJS.
