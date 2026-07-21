# Smart Attendance System — Implementation Plan

**Source:** CSE491 Capstone Report, EIU (Tran Minh Nghia, Do Nguyen Quang Hung, Trinh Nguyen Huy Hoang; supervisor Ha Minh Ngoc)
**Purpose of this doc:** Turn the analysis/design report into an actionable build plan for an AI coding agent + human dev(s). The report covers analysis & design only — no code exists yet. This plan sequences the actual implementation.

---

## 1. System Summary (from report)

Web-based attendance platform with a **three-layer verification** on check-in:
1. **Network verification** — client public IP must match an authorized campus subnet (`allowed_network` table, cached in Redis).
2. **GPS geofencing** — client GPS point validated server-side against room location via PostGIS `ST_DWithin`, WGS84. Radius hidden from frontend.
3. **Biometric verification** — MediaPipe (client-side face detection/crop) → FastAPI AI service does liveness (MiniFASNetV2) + face embedding (InsightFace/ArcFace) → NestJS compares embedding via pgvector cosine distance (`<=>`) against stored profile.

**Stack**
- Frontend: Next.js (mobile-first for students, desktop-first for lecturer/admin), PWA
- Backend: NestJS (auth, business logic, BullMQ producer/consumer, RBAC at edge)
- AI service: FastAPI in Docker (stateless, ONNX Runtime + InsightFace + MiniFASNetV2)
- DB: PostgreSQL + `pgvector` (512-dim embeddings, HNSW index) + PostGIS (`GEOGRAPHY(Point,4326)`)
- Cache/Queue: Redis + BullMQ (IP allow-list cache, JWT blacklist, async check-in job buffering)
- IDs: UUIDv7 everywhere
- Reporting: ExcelJS (client-side generation), PDF export

**Roles:** Student, Lecturer, Administrator (RBAC). See use-case diagrams in report §3.3 for the full per-role feature list.

**Explicit out-of-scope (do not build):** native iOS/Android apps, CCTV/turnstile/hardware integration, offline attendance, full ERP/LMS (grades beyond attendance %, tuition, enrollment).

---

## 2. Repository Structure (monorepo)

```
smart-attendance/
├── apps/
│   ├── web/                # Next.js — student/lecturer/admin UIs
│   ├── api/                 # NestJS — core backend orchestrator
│   └── ai-service/          # FastAPI — liveness + face embedding (Dockerized)
├── packages/
│   ├── shared-types/        # DTOs / API contracts shared FE<->BE
│   └── db/                  # Prisma or TypeORM schema, migrations, seeders
├── infra/
│   ├── docker-compose.yml   # postgres(+postgis+pgvector), redis, ai-service, api, web
│   └── docker/ai-service.Dockerfile
└── docs/
    └── this plan, ERD, API contracts
```

Decide ORM: **Prisma** is recommended for NestJS + Postgres + fast migrations; note it needs raw SQL escape hatches for PostGIS/pgvector operators (`ST_DWithin`, `<=>`) since these aren't natively typed — plan for `$queryRaw`.

---

## 3. Build Phases

### Phase 0 — Environment & Scaffolding
- [ ] Init monorepo (pnpm/turborepo workspaces).
- [ ] `docker-compose` with `postgres` (use `pgvector/pgvector:pg16` or `postgis/postgis` image — need **both** extensions, so use a custom image or run `CREATE EXTENSION postgis; CREATE EXTENSION vector;` on a postgis base image that also builds pgvector), `redis`, placeholder `ai-service`.
- [ ] Scaffold NestJS app with modules stubbed per domain (auth, users, classes, sessions, attendance, disputes, config, audit).
- [ ] Scaffold Next.js app with route groups: `/student`, `/lecturer`, `/admin`, shared auth.
- [ ] Scaffold FastAPI service with `/health`, `/liveness`, `/embed` endpoint stubs.
- [ ] CI: lint/typecheck/test on PR for all three apps.

### Phase 1 — Data Layer
- [ ] Implement full schema from report §3.6.4 (17 tables: role, user, student_profile, lecturer_profile, semester, subject, room, allowed_network, class_section, section_schedule, enrollment, class_session, attendance, attendance_details, attendance_dispute, system_configuration, audit_logs).
- [ ] All PKs = UUIDv7 (use a library like `uuidv7` npm package; Postgres 17+ has native `uuidv7()`, otherwise generate app-side).
- [ ] `room.location` = `GEOGRAPHY(Point,4326)`; `student_profile.face_embedding` = `VECTOR(512)`.
- [ ] Add HNSW index on `face_embedding` (`CREATE INDEX ... USING hnsw (face_embedding vector_cosine_ops)`).
- [ ] Add spatial index on `room.location` (GiST, default with PostGIS geography).
- [ ] Seed data: roles, one semester, a few subjects/rooms/allowed networks, demo users per role.

### Phase 2 — Auth & RBAC
- [ ] JWT auth (access + refresh), stored HttpOnly/SameSite cookies.
- [ ] Redis-backed JWT blacklist for logout/revocation.
- [ ] RBAC guard/middleware (Student / Lecturer / Admin) — enforce at NestJS guard layer (edge-layer enforcement can come later via middleware/CDN if needed).
- [ ] Change password endpoint (all roles).

### Phase 3 — AI Service (FastAPI)
- [ ] `/liveness` endpoint wrapping MiniFASNetV2 (ONNX) — returns pass/fail + score.
- [ ] `/embed` endpoint wrapping InsightFace/ArcFace — returns 512-dim float vector.
- [ ] Combine into one `/verify` call to minimize round trips: accept cropped face image → run liveness first, short-circuit on fail, else return embedding.
- [ ] Dockerize with pinned model weights (document license/source — InsightFace models).
- [ ] Load test target: sub-second CPU latency per frame (per report §3.2.2) — benchmark early, this is a real risk with CPU-only inference.

### Phase 4 — Core Check-In Flow (the critical path)
Implements Figure 5 (Student Check-In Activity Diagram) exactly:
- [ ] Frontend: MediaPipe face detection loop → auto-capture frame via canvas when face detected → crop/resize to 1:1 → compress.
- [ ] Frontend: capture GPS (`navigator.geolocation`) + let backend read IP from request headers.
- [ ] Frontend: Virtual Camera Guard — inspect WebRTC device labels, block known virtual-cam software (OBS, ManyCam) before allowing capture.
- [ ] Backend `POST /attendance/checkin`:
  1. Verify network IP against `allowed_network` (Redis cache first, fallback DB).
  2. Verify GPS via `ST_DWithin(room.location, student_point, room.radius)` (raw SQL query).
  3. Forward cropped face to AI service `/verify`.
  4. On liveness pass, fetch `student_profile.face_embedding`, run cosine distance query (`<=>`) against submitted vector, compare to `system_configuration` threshold.
  5. On all passes: insert `attendance` + `attendance_details` (confidence, ip, gps, device info) row.
  6. On any failure: write `audit_logs` with `failure_reason` enum (`INVALID_IP`, `INVALID_GPS`, `LIVENESS_FAILED`, `LOW_SIMILARITY`).
- [ ] Async path: put check-in payload on BullMQ queue, worker executes steps above, frontend polls or uses SSE for result (per architecture diagram Fig.6).
- [ ] Session-level toggles: `class_session.network_validation_enabled / gps_validation_enabled / face_validation_enabled` — lecturer can flip these for a live session (Toggle Session Validation Controls use case) to handle outages.

### Phase 5 — Student Features
- [ ] Dashboard: today's schedule (from `section_schedule` + `class_session`), check-in button, live status.
- [ ] Personal attendance history view.
- [ ] Face profile registration flow (capture 2–3 images → AI embed → store vector + encrypted reference images AES-256).
- [ ] Absence-risk alerts (simple threshold calc from attendance %).
- [ ] Dispute submission form (reason + evidence image upload) → `attendance_dispute`.

### Phase 6 — Lecturer Features
- [ ] Real-time dashboard: assigned classes, today's sessions, live attendance % (poll or SSE).
- [ ] Class detail page: roster, per-student status, manual override (present/late/absent/excused).
- [ ] Session controls: open/lock session, countdown timer, toggle validation layers.
- [ ] Dispute review portal: approve/reject with note, cross-reference `attendance_details`.
- [ ] Bulk student import via Excel (ExcelJS parse) → create accounts + enroll.
- [ ] Export attendance report (Excel/PDF), generated client-side via ExcelJS.
- [ ] Reset assigned student password.

### Phase 7 — Admin Features
- [ ] CRUD: users, subjects, semesters, rooms (with lat/lng/radius picker on a map), allowed networks, class sections/schedules.
- [ ] System configuration screen: face-match threshold, GPS radius defaults, etc. (writes to `system_configuration`, logged in `audit_logs`).
- [ ] Delete student face identity profile (hard delete of embedding + reference images).
- [ ] Global dashboard: attendance-rate analytics across university.
- [ ] Audit log viewer/filter.

### Phase 8 — Session Auto-Generation
- [ ] Cron/scheduled job: generate `class_session` rows from `section_schedule` rules ahead of time (e.g., nightly, next N days).
- [ ] Session status transitions: scheduled → ongoing → completed/cancelled (time-based or lecturer-triggered).

### Phase 9 — Privacy/Lifecycle Jobs
- [ ] End-of-semester cron: purge raw check-in images from disk, null out file-path/crypto metadata in `attendance_details`, keep only statistical fields.
- [ ] Admin-triggered erasure workflow: lecturer requests → admin executes → hard delete of biometric data.
- [ ] Encrypt reference images at rest (AES-256), decrypt only in-memory over HTTPS streaming.
- [ ] Consent gate before any face enrollment capture.

### Phase 10 — Hardening & Non-Functional
- [ ] Load test check-in endpoint for "morning burst" concurrency; verify BullMQ backpressure behaves.
- [ ] Confirm AI service horizontal scaling behind load balancer (stateless — should be straightforward).
- [ ] Security review: JWT cookie flags, RBAC edge enforcement, rate limiting on `/checkin`, SQL injection guard on raw PostGIS/pgvector queries.
- [ ] PWA setup: manifest, service worker for static asset caching (not offline attendance, just resilience of UI shell).
- [ ] Cross-browser check: `navigator.mediaDevices`/`navigator.geolocation` support on Safari vs Chrome mobile (known risk in report §4.3.4).

---

## 4. Suggested Build Order for the Agent (dependency-aware)

1. Phase 0 (scaffolding) → 2. Phase 1 (schema) → 3. Phase 2 (auth/RBAC) → 4. Phase 3 (AI service, can be built in parallel with 1–2) → 5. Phase 4 (check-in flow, the core integration point) → 6. Phase 5–7 (role UIs, can parallelize across student/lecturer/admin once check-in + auth exist) → 7. Phase 8–9 (automation/compliance jobs) → 8. Phase 10 (hardening, last).

**Critical path:** Phase 1 (schema) → Phase 3 (AI contracts) → Phase 4 (check-in flow). Everything else is UI built on top of these APIs, so get the check-in contract stable early and treat it as the API the rest of the system depends on.

---

## 5. Open Decisions Before Coding Starts

These aren't fully specified in the report — flag to the human dev before the agent proceeds:

- **ORM choice** (Prisma vs TypeORM) — affects how raw PostGIS/pgvector queries are wired in.
- **Postgres image**: need an image with both PostGIS and pgvector compiled in, or build a custom Dockerfile (`postgis/postgis` + manual pgvector build, or `pgvector/pgvector` + manual postgis install).
- **Realtime channel**: SSE vs polling for lecturer live dashboard and check-in result — report mentions both as options, pick one for MVP (SSE recommended given BullMQ backend).
- **InsightFace model variant** and where weights are hosted/licensed for redistribution in the Docker image.
- **Excel import format** for bulk student creation (exact column schema) — needs a template defined before Phase 6 import feature.
- **Hosting/infra target** (single VM via docker-compose vs k8s) — affects Phase 10 scaling work.

---

## 6. Known Risks Carried Over from Report §4.3

| Risk | Mitigation already designed | Still needs eng. attention |
|---|---|---|
| Deepfake / 3D mask spoofing | Virtual Camera Guard, MiniFASNetV2 | Consider challenge-response liveness later (blink/turn) |
| Classroom network congestion | PWA asset caching, edge-side crop before upload, manual override | Test actual upload size/latency on campus wifi |
| Biometric data privacy | AES-256 refs, consent gate, semester purge cron | Confirm against Decree 13/2023/ND-CP specifics with legal/compliance |
| Device fragmentation | Web-only, standard browser APIs | Explicit fallback UX when camera/GPS permission denied |

---

## 7. Definition of Done for MVP

- Student can register a face profile, then check in via network+GPS+face and see a success/fail result within a few seconds.
- Lecturer can see live attendance for an ongoing session, manually override a status, and export a class report.
- Admin can manage rooms/networks/users and configure the recognition threshold.
- Dispute can be raised by a student and resolved by a lecturer.
- End-of-semester purge job runs and clears raw images while keeping attendance stats.
