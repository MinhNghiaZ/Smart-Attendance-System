> 🌐 Language: **English** | [Tiếng Việt](../docs/vi/services/backend.md)

# Backend Service (`attendance-backend`)

Core NestJS 11 + Prisma 7 orchestrator for the Smart Attendance System. It manages authentication, RBAC, academic master data, campus IP/CIDR validation, PostGIS GPS geofencing, encrypted biometric storage, orthogonal embedding transformation, BullMQ asynchronous check-in queues, Redis Pub/Sub SSE streams, audit logging, and 4 distributed-locked cron jobs.

## Directory Structure

```text
backend/
├── docker/               # Custom PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3 Dockerfile & init scripts
├── prisma/
│   ├── schema.prisma     # Source of truth for all 17 tables & enums (native uuidv7())
│   ├── migrations/       # SQL migrations (includes hand-added CHECKs, GiST & HNSW indexes)
│   └── seed.ts           # Idempotent demo seed script
├── prisma.config.ts      # Prisma 7 config (holds DATABASE_URL, loads dotenv)
├── docker-entrypoint.sh  # Runs `prisma migrate deploy` + conditional seed on empty DB
├── src/
│   ├── app.module.ts     # Global module & guard order
│   ├── main.ts           # Helmet, 10MB body parser, CORS, trust proxy, Swagger /api/docs
│   ├── generated/prisma/ # Committed Prisma 7 CJS client output
│   ├── i18n/{en,vi}/     # nestjs-i18n translation bundles (fallback: vi)
│   ├── config/           # configuration.ts & class-validator env.validation.ts
│   ├── common/           # HttpExceptionFilter, ValidationPipe, getClientIp, OrthogonalTransformService
│   ├── auth/             # Login, Google OAuth, 2FA OTP, forgot/reset password, JWT cookies, guards
│   ├── users/            # /users (Admin) & /students (Lecturer account creation/reset)
│   ├── biometrics/       # /biometrics register/image/delete + AES-256-GCM disk storage
│   ├── ai-client/        # HTTP client to FastAPI /api/faces/verify (X-AI-Service-Key)
│   ├── face-recognition/ # pgvector 1:1 cosine verify + Redis-cached min_confidence
│   ├── geofencing/       # PostGIS ST_DWithin geography validation
│   ├── network/          # /networks CIDR CRUD + ipaddr.js matching (Redis-cached)
│   ├── attendance/       # Check-in queue producer, BullMQ processor, SSE relay/streams, face reviews
│   ├── disputes/         # Student appeals & lecturer/admin resolution (approved → excused)
│   ├── dashboard/        # Role dashboards + /lecturer/timetable (reschedule/cancel/makeup)
│   ├── class-sections/   # Sections, enrollments, Excel import parser & template
│   ├── section-schedules/# Recurring weekly rules & manual session generation
│   ├── semesters/, subjects/, rooms/ # Master data CRUD (PostGIS rooms)
│   ├── audit-logs/       # Read-only admin audit log API
│   ├── mail/             # SMTP mailer for 2FA & password reset
│   └── jobs/             # 4 cron tasks + RedisLockService
└── test/                 # Live DB/Redis E2E specs (jest-e2e-setup.ts raises throttle limits)
```

## Critical Architecture Notes & Gotchas

### 1. Global Guard Order (`src/app.module.ts`)
Guards execute strictly in declaration order:
1. `ThrottlerGuard` — Global `100 req / 60s` (`THROTTLE_LIMIT` / `THROTTLE_TTL_MS`); login/google `5 req / 60s`; check-in & biometric registration `10 req / 60s`.
2. `JwtAuthGuard` — Reads `access_token` from `HttpOnly` cookie (or Bearer header). Use `@Public()` to opt out.
3. `RolesGuard` — Enforces `@Roles(...)` metadata on controller or handler.

### 2. Prisma 7 Gotchas
- **No `url` inside `schema.prisma`:** `DATABASE_URL` is configured in `prisma.config.ts`.
- **Keep `provider = "prisma-client"` and `moduleFormat = "cjs"`:** Required for NestJS CommonJS runtime compatibility.
- **Generated client is committed** at `src/generated/prisma/`. Run `npx prisma generate` after every schema edit, and rebuild (`dist/`) so watch mode does not serve stale client code.
- **PostGIS & pgvector unsupported types:** `student_profile.face_embedding` (`vector(512)`), `room.location` (`geography(Point,4326)`), and `attendance_details.student_location` (`geography(Point,4326)`) are omitted from Prisma types. Reads require `$queryRaw`; writes to NOT-NULL geography columns require `$executeRaw`.
- **Native `uuidv7()` PKs:** Requires **PostgreSQL 18**. Do not use `@IsUUID(4)` in DTOs — use `@IsUUID()`.
- **Hand-added SQL constraints:** Migration files include manual `CHECK` constraints, PostGIS GiST indexes, and the pgvector HNSW index (`m=16, ef_construction=64`). Preserve them when authoring migrations.

### 3. Biometrics & Embedding Protection
- `BiometricStorageService` and `AttendanceStorageService` encrypt images with **AES-256-GCM** using `BIOMETRIC_ENCRYPTION_KEY` (64 hex chars). Magic-byte inspection enforces JPEG/PNG/WebP before calling AI.
- `OrthogonalTransformService` (`src/common/crypto/orthogonal-transform.service.ts`) generates a deterministic `512×512` orthogonal matrix from `EMBEDDING_TRANSFORM_SECRET` and persists it as `matrix_v1.bin` (2 MB Float64) in `BIOMETRIC_STORAGE_PATH` to prevent BLAS/floating-point drift.
- **Never rotate or lose `BIOMETRIC_ENCRYPTION_KEY` or `EMBEDDING_TRANSFORM_SECRET`** after enrollment without a planned re-encryption/re-enrollment migration.

### 4. BullMQ, SSE & Realtime Events
- Queue prefix: `smart-attendance`, name: `attendance`, job: `submit-attendance`, concurrency: `2`, retries: `3` (delay `2000 ms`, **only** `AiServiceUnavailableException` is retried).
- `AttendanceEventRelay` listens to BullMQ `completed`/`failed` events and publishes to Redis channel `smart-attendance:attendance:events`.
- `AttendanceRealtimeService` fans out events to `GET /attendance/jobs/:jobId/events` (student, 45s auto-close) and `GET /attendance/sessions/:sessionId/live` (lecturer). `GET /attendance/jobs/:jobId/status` stays available as a polling fallback.

### 5. Scheduled Cron Jobs (`src/jobs/tasks/`, timezone `Asia/Ho_Chi_Minh`)
All jobs acquire a distributed lock via `RedisLockService`:

| Job | Default Schedule | Behavior |
| --- | --- | --- |
| `SessionGenerationJob` | `0 2 * * *` (02:00 daily) | Generates `class_session` rows from active/upcoming `section_schedule` rules (idempotent via unique `(schedule_id, session_date)`). |
| `AttendanceImageCleanupJob` | `0 3 * * 0` (Sun 03:00) | Deletes AES-256-GCM `.enc` files in `storage/attendance/` for closed semesters (`semesterEndDate < today - graceDays AND isActive = false`), sets `image_path = '[PURGED_BY_RETENTION_POLICY]'`. **Never touches `storage/biometrics/`.** |
| `SessionStatusUpdateJob` | `*/5 * * * *` | Syncs `scheduled → ongoing → completed` (with downtime recovery); ignores `cancelled`. |
| `AttendanceFinalizationJob` | `* * * * *` | Marks unsubmitted/eligible `pending` records as `absent` (`CHECKIN_EXPIRED`) once past `startTime + maxLateMinutes` inside Serializable transactions; preserves `present`, `late`, `excused`, `MANUAL`, and pending face reviews. |

### 6. Default Time Windows & Thresholds
- Check-in window defaults: `earlyBufferMinutes = 10`, `gracePeriodMinutes = 15`, `maxLateMinutes = 30` (overridable per `class_section` or `class_session`).
- Face match threshold: `system_configurations['face_recognition.min_confidence']` (seeded `0.70`, code fallback `0.65`, cached 5 min in Redis). Note: `system_configurations` currently has **no HTTP CRUD controller**; updates are done via DB/seed.
- Mask thresholds: `MASK_THRESHOLD_REGISTER=0.95`, `MASK_THRESHOLD_CHECKIN=0.95`.

## Required Environment Variables (`backend/.env`)

Validated strictly at boot by `src/config/env.validation.ts`. Copy from [`backend/.env.example`](.env.example).

| Variable | Requirement / Default |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 18 connection URI |
| `PORT` | `3001` |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `localhost` / `redis`, `6379`, password required in prod |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Distinct strings, **≥ 32 chars each** |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | `24h`, `7d` (`remember`/`google` refresh: `180d`) |
| `ALLOWED_ORIGIN` | Comma-separated frontend origins (e.g. `http://localhost:3000`) |
| `AI_SERVICE_URL` | `http://localhost:8000` (local) or `http://ai-service:8000` (Docker) |
| `AI_SERVICE_API_KEY` | **≥ 32 chars**, must match `ai-service/.env` |
| `AI_SERVICE_TIMEOUT_MS` | Optional, default `5000` (500–30000) |
| `BIOMETRIC_ENCRYPTION_KEY` | **64 hex chars** (AES-256-GCM key) |
| `EMBEDDING_TRANSFORM_SECRET` | **≥ 32 chars** (orthogonal matrix passphrase) |
| `BIOMETRIC_STORAGE_PATH` / `ATTENDANCE_STORAGE_PATH` | Defaults: `storage/biometrics`, `storage/attendance` |
| `MASK_THRESHOLD_REGISTER` / `MASK_THRESHOLD_CHECKIN` | Optional, default `0.95` |
| `ENABLE_2FA`, `MAX_PASSWORD_RESETS_PER_DAY` | Optional, defaults `true`, `5` |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM` | Optional SMTP settings for 2FA & password reset |
| `CRON_SESSION_GENERATION_SCHEDULE`, `CRON_IMAGE_CLEANUP_SCHEDULE`, `CRON_STATUS_UPDATE_SCHEDULE`, `CRON_IMAGE_RETENTION_GRACE_DAYS` | Optional overrides (grace days default `0`) |

## Commands (run inside `backend/`)

```sh
npm ci                                            # Install deps
npx prisma generate                               # Regenerate Prisma 7 client
npx prisma migrate dev                            # Create/apply dev migrations
npx prisma migrate deploy                         # Apply prod migrations
npx prisma db seed                                # Seed demo data (admin / SeedPass@2025)
npm run start:dev                                 # Watch mode on :3001
npm run build                                     # Compile to dist/
npm run lint                                      # ESLint with --fix
node node_modules/jest/bin/jest.js --runInBand    # Unit tests (matches CI)
npm run test:cov                                  # Unit tests with coverage
npm run test:e2e                                  # Live DB + Redis E2E (requires seeded infra)
```

Swagger UI is served at `http://localhost:3001/api/docs` (restrict exposure in production). See [`docs/api/api_design.md`](../docs/api/api_design.md) for the complete endpoint reference.
