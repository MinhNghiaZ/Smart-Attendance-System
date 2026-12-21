> 🌐 Language: **English** | [Tiếng Việt](vi/HANDOVER.md)

# Project Handover Guide (v1.0 → Phase 2)

This document is the primary onboarding manual for the successor EIU team taking over **Smart Attendance System** from the graduating v1.0 Capstone team (Tran Minh Nghia, Do Nguyen Quang Hung, Trinh Nguyen Huy Hoang; Supervisor: MSc. Ha Minh Ngoc).

---

## 1. Executive Status — What Works Today

Smart Attendance System **v1.0 is feature-complete, containerized, CI-checked, and field-validated** across both controlled load simulations and a 4-session live campus pilot at EIU.

| Area | Status | Notes |
| --- | --- | --- |
| 5-container Docker Compose stack | ✅ Ready | `frontend`, `backend`, `ai-service`, `db` (PG 18 + PostGIS 3.6 + pgvector 0.8.3), `redis` |
| Adaptive 3-layer check-in pipeline | ✅ Field-validated | Strict Campus IP (`Layer 1`) + Soft GPS Warning (`Layer 2`) + Stateless AI/pgvector (`Layer 3`) |
| Auto-registration & face mismatch review | ✅ Field-validated | First-time auto-enrollment + `attempt >= 2` `PENDING_FACE_REVIEW` queue via SSE |
| Role-based web portals (Admin / Lecturer / Student) | ✅ Ready | `27` Next.js App Router pages (`vi`/`en`), client-side ExcelJS export, Excel student import |
| Real-time SSE + polling fallback | ✅ Ready | Redis Pub/Sub channel `smart-attendance:attendance:events` |
| Security baseline & automated retention | ✅ Ready | HttpOnly JWT + RT rotation + 2FA + Google OAuth + AES-256-GCM + `X-AI-Service-Key` + closed-semester photo purge |
| Automated testing & GitHub Actions CI | ✅ Green baseline | `770` core tests (`555` BE Jest, `72` E2E, `115` FE Vitest, `28` AI unittest) + `26` Playwright CI specs |
| Production edge lockdown & per-user revocable templates | ⏳ Phase 2 | Tracked in [`ROADMAP.md`](ROADMAP.md) |

## 2. System Inventory

- **Services (5 containers):** `attendance-frontend` (`:3000`), `attendance-backend` (`:3001`), `smart-attendance-ai` (`:8000`, internal only), `vector-geo-db` (`:5432`), `attendance-redis` (`:6379`).
- **Database (17 tables, Prisma 7, native `uuidv7()`):** `role`, `user`, `student_profile`, `lecturer_profile`, `semester`, `subject`, `room`, `allowed_network`, `class_section`, `section_schedule`, `enrollment`, `class_session`, `attendance`, `attendance_details`, `attendance_dispute`, `system_configurations`, `audit_logs`. Source of truth: [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma).
- **Backend API (17 NestJS controllers + 2 internal AI endpoints):** Documented in [`docs/api/api_design.md`](api/api_design.md) and live Swagger UI at `/api/docs`.
- **Frontend Routes (27 pages):**
  - Public: `/`, `/login`, `/forgot-password`, `/unauthorized`
  - Admin (`10`): `/admin/{dashboard,users,subjects,rooms,network,classes,classes/[id],setup-class,logs,settings}`
  - Lecturer (`7`): `/lecturer/{dashboard,classes,classes/[id],timetable,students,disputes,settings}`
  - Student (`6`): `/student/{dashboard,face-register,checkin/[session_id],history,disputes,settings}`
- **Background Cron Jobs (`Asia/Ho_Chi_Minh`, Redis-locked):**
  - `SessionGenerationJob` (`0 2 * * *`)
  - `AttendanceImageCleanupJob` (`0 3 * * 0`)
  - `SessionStatusUpdateJob` (`*/5 * * * *`)
  - `AttendanceFinalizationJob` (`* * * * *`)
- **Realtime SSE Streams:** `GET /attendance/jobs/:jobId/events` (student, 45s auto-close) and `GET /attendance/sessions/:sessionId/live` (lecturer).

## 3. Empirical Field Pilot & Benchmark Summary

### 4-Session Live EIU Campus Pilot
Conducted across 2 real classes (`63 + 34 = 97` enrolled student seats):
- **Total attending student-sessions:** `156` across 4 sessions; **`375` Layer-3 biometric captures**.
- **Web self-check-in adoption:** rose from **`85.4%` → `92.9%`** between Session 1 and Session 4.
- **Retries per Layer-3 pass:** dropped from **`3.69×` → `1.58×`** after fixing iOS mobile camera/GPS permission flows, compact-screen UI layout, and removing the noisy sunglasses heuristic.
- **GPS accuracy:** **`93.93%`** of check-ins fell inside the `50 m` geofence radius (median distance **`4.56 m`**).
- **Fraud prevention test (Session 4):** An attempted remote off-campus check-in was rejected immediately at Layer 1 (`IP_NOT_ALLOWED`).

### Verified Performance Baselines
- **HTTP Load Test (`tests/load/load-test.mjs`):** `1,150` concurrent requests (`50 → 150` users), `159.2–337.2 req/s`, **`0%` 5xx**; single-IP burst `150` reqs → `100` OK + `50` `429 TOO_MANY_REQUESTS`.
- **Database Scaling (PG 18):** PostGIS `ST_DWithin` median `1.28 ms`; pgvector HNSW (`m=16, ef_construction=64`) 1:N search `1.38 ms` (1k), `3.31 ms` (5k), `4.33 ms` (10k vectors).
- **Optimized AI CPU Scaling (`N=30`, 12-thread host):** `C=1: 1.34 req/s (p50 728 ms)` → `C=8: 5.29 req/s (p50 1,327 ms)` (improved from legacy `~1.0 req/s` pre-optimization).
- **BullMQ HTTP 202 Ingestion (`C=50`):** `p50 = 251 ms` (`179.9 req/s`).
- **Dec 10, 2026 Full-AI 600-Student Simulation (`tests/load/school-simulation.mjs`):** `600` distinct faces / `4` classes × `150` students, `1,846` HTTP requests, `1,220` real AI inferences, **`423.28 s` (`7m 3.3s`)**, `73 ms` median HTTP 202 ingestion, **`0%` 5xx**.

> Do **not** cite files under `docs/archive/benchmarks/` as current performance — those are legacy August 2026 measurements recorded before `buffalo_l` pruning and `run_in_threadpool` optimization.

## 4. Critical Design Decisions — Do Not Break Accidentally

1. **Sunglasses Check Removed (`2026-11-18`):** Removed across AI, backend, and frontend because clear prescription eyeglasses triggered false positives during Pilot Session 3. Re-introducing occlusion checks requires glare normalization and formal evaluation first.
2. **Adaptive Soft GPS Warning (Layer 2):** Classroom GPS drift indoors caused false rejections. When IP (`Layer 1`) and Face (`Layer 3`) pass, missing or out-of-range GPS marks attendance `present`/`late` with `[WARNING] OUT_OF_RANGE` (`2/3`) and triggers `LocationGuideModal` — **never** revert to hard-blocking indoors without campus Wi-Fi/BLE positioning.
3. **Zero-Friction Auto-Registration & Anti-Bypass Guard:** First-time check-ins with `face_embedding IS NULL` auto-enroll (`[FIRST_TIME_AUTO_REGISTER]`) after passing Liveness + Mask + Frontal checks. `isReRegistration=true` requires a **prior failed face-match attempt in the same session** and routes to `PENDING_FACE_REVIEW` for lecturer approval — do not weaken that server-side check.
4. **Manual Overrides Preserve Historical Tags:** `overrideSingleAttendance` / `batchOverrideAttendance` keep original error tags in `attendance.note` and `verification_summary`, store the override reason in `audit_logs`, and exclude `MANUAL` records from face review queues.
5. **Key & Matrix Immutability:** `BIOMETRIC_ENCRYPTION_KEY` (AES-256-GCM) and `EMBEDDING_TRANSFORM_SECRET` + `matrix_v1.bin` **cannot be changed** in-place after students enroll without breaking decryption and cosine matching.
6. **`system_configurations` Is DB-Managed:** There is currently **no HTTP CRUD controller** for `system_configurations` (e.g., `face_recognition.min_confidence = 0.70`, code fallback `0.65`, cached 5 min in Redis). Changing it in DB requires up to 5 minutes (or clearing Redis key `config:face_recognition.min_confidence`) to take effect.
7. **Server-Side Authority Only:** Room coordinates/radius are never sent to clients; `studentId` comes exclusively from JWT `req.user.sub`; frontend never decides `present`/`absent` from step counts.

## 5. Known Limitations & Pre-Public Repo Checklist

Before making this repository **public** or deploying outside a trusted campus subnet, address these items:

1. **Host ports in base `docker-compose.yml`:** Ports `3001`, `5432`, and `6379` are currently published to the host. Remove or firewall them behind a `docker-compose.prod.yml` override.
2. **Proxy IP trust boundary (`getClientIp`):** `backend/src/common/utils/client-ip.util.ts` reads `cf-connecting-ip`, `x-forwarded-for`, and `x-real-ip` directly; ensure Nginx/firewall blocks direct external traffic to ports `3000`/`3001` so clients cannot spoof headers.
3. **External MediaPipe CDN:** Frontend currently loads MediaPipe BlazeFace WASM/model files from a CDN; self-host them under `frontend/public/` for air-gapped reliability and strict CSP.
4. **Git history hygiene:** As noted in [`docs/architecture/local-data-and-ai-security.md`](architecture/local-data-and-ai-security.md), `.gitignore` only stops *future* commits. Audit older git commits for test images/backups/personal data and consider a clean export branch before making the repo public.
5. **Current cryptographic trade-off:** `OrthogonalTransformService` uses a single global matrix `matrix_v1.bin` across all students (protects against raw DB dump inversion, but lacks per-user revocation/unlinkability under ISO/IEC 24745). Upgrade path is specified in [`ROADMAP.md`](ROADMAP.md) Track 2.
6. **CI gaps:** GitHub Actions does not yet run live-DB E2E tests (`backend/test`), full-repo ESLint, or accuracy benchmarks against a real labeled dataset.

## 6. Day-1 Onboarding Checklist for Successor Team

- [ ] Clone the repo and read [`README.md`](../README.md), this guide, and [`ROADMAP.md`](ROADMAP.md).
- [ ] Request transfer/rotation of **production secrets** separately (never via Git or chat): `backend/.env`, `ai-service/.env`, Cloudflare/Nginx config, and SMTP credentials.
- [ ] Verify local startup using Option B in [`README.md`](../README.md) (`docker-compose.dev.yml` + NestJS + Next.js).
- [ ] Run all 4 automated test suites locally (`backend` Jest, `frontend` Vitest, `ai-service` unittest, Playwright visual specs).
- [ ] Verify access to the EIU deployment VM (if transferred), confirm disk free space (reference VM had `5.5 GB` free / `81%` used), and take a baseline `pg_dump` + `biometric-storage` backup before making changes.
- [ ] Review [`docs/ui-copy-guidelines.md`](ui-copy-guidelines.md) before modifying UI labels or notifications (e.g., dispute approval sets status to `excused`, not `present`).
- [ ] Pick your Phase-2 track(s) from [`ROADMAP.md`](ROADMAP.md) and enable GitHub branch protection requiring all 4 CI jobs on `main`.
