> 🌐 Language: **English** | [Tiếng Việt](../vi/architecture.md)

# System Architecture

This document reflects the verified **v1.0 `main` codebase** of **Smart Attendance System**. For historical design drafts, see [`docs/archive/`](../archive/README.md).

---

## 1. High-Level Multi-Service Architecture

```mermaid
flowchart LR
    Client["Student Mobile PWA /<br/>Lecturer & Admin Desktop"] -->|HTTPS + HttpOnly Cookie| Proxy["Nginx + Cloudflare<br/>(Real IP + Unbuffered SSE)"]
    Proxy --> FE["attendance-frontend<br/>Next.js 16 (:3000)<br/>src/proxy.ts + /api/* Rewrite"]
    FE -->|REST + SSE| BE["attendance-backend<br/>NestJS 11 + Prisma 7 (:3001)<br/>Guards + BullMQ"]
    BE -->|Queues / Locks / Cache /<br/>SSE PubSub| Redis["attendance-redis<br/>Redis 7 Alpine (:6379)"]
    BE -->|PostGIS + pgvector<br/>17 UUIDv7 Tables| DB["vector-geo-db<br/>PostgreSQL 18 (:5432)"]
    BE -->|inference-net only<br/>X-AI-Service-Key| AI["smart-attendance-ai<br/>FastAPI + ONNX CPU (:8000)"]
    BE -.->|AES-256-GCM .enc<br/>+ matrix_v1.bin| Vol["biometric-storage<br/>/app/storage"]
```

### Container & Network Isolation (`docker-compose.yml`)
- **`internal-net`:** Connects `frontend`, `backend`, `db`, and `redis`.
- **`inference-net`:** Dedicated bridge connecting only `backend` and `ai-service`. The AI container uses `expose: ["8000"]` (no host port in production).
- **Persistent volumes:** `pgdata`, `redisdata`, `insightface-models` (`/root/.insightface`), and `biometric-storage` (`/app/storage/biometrics` + `/app/storage/attendance`).

## 2. Adaptive 3-Layer Check-In, Auto-Registration & Face Review Workflow

```mermaid
flowchart TD
    S["Student Mobile PWA<br/>MediaPipe 1:1 Crop + VirtualCameraGuard + GPS"] -->|POST /attendance/check-in| Q["202 Accepted + jobId<br/>BullMQ Queue (concurrency=2)"]
    Q --> L1{"Layer 1: Campus IP<br/>allowed_network CIDR"}
    L1 -->|Fail| R1["Reject Immediately<br/>[AUTO] IP_NOT_ALLOWED"]
    L1 -->|Pass| P{"face_embedding exists<br/>in student_profile?"}

    P -->|NULL: 1st Check-In| AR["AI: Frontal + Mask (<0.95) + Liveness (>=0.45)<br/>Encrypt AES-256-GCM + M*e<br/>Mark Present/Late [FIRST_TIME_AUTO_REGISTER]"]

    P -->|Exists| L3["Layer 3: AI /api/faces/verify<br/>SCRFD + Mask + MiniFASNetV2 + ArcFace 512-d<br/>pgvector <=> vs min_confidence (0.70* / 0.65)"]
    L3 -->|Match| L2{"Layer 2: PostGIS ST_DWithin<br/>Room Geography vs GPS"}
    L2 -->|Inside Radius| OK3["Present / Late (3/3)"]
    L2 -->|Outside / Missing| OK2["Present / Late (2/3)<br/>[WARNING] OUT_OF_RANGE + LocationGuideModal"]

    L3 -->|Mismatch < threshold| M{"attempt >= 2 &<br/>isReRegistration=true?"}
    M -->|No| FAIL["Pending/Fail: LOW_SIMILARITY<br/>Prompt Retry"]
    M -->|Yes + Prior Fail Guard| REV["Temp Present/Late<br/>[AUTO] PENDING_FACE_REVIEW"]
    REV -->|Redis Pub/Sub → SSE| UI["Lecturer FaceReviewQueueModal"]
    UI -->|Approve| APP["Overwrite Reference Profile<br/>[FACE_APPROVED]"]
    UI -->|Reject| REJ["Mark Absent<br/>[FACE_REJECTED]"]
```

*`*` `face_recognition.min_confidence` is stored in `system_configurations` (`0.70` seeded; code fallback `0.65`; cached 5 min in Redis).*

### Key Pipeline Guarantees
- **Layer 1 (Network):** Strict enforcement via `getClientIp(req)` (`cf-connecting-ip` → `x-forwarded-for` → `x-real-ip` → `req.ip`) matched against active CIDRs in Redis via `ipaddr.js`.
- **Layer 2 (Geofencing):** Server-side PostGIS `ST_DWithin` only. Room latitude, longitude, and radius are **never returned** to the client. Soft warning avoids falsely locking indoor students when GPS drifts or times out.
- **Layer 3 (Biometrics):** Stateless AI checks run inside `run_in_threadpool` (InsightFace `buffalo_l` pruned to `["detection", "recognition"]`, dominant foreground face filter `>= 2.5×`, `FACE_TOO_CLOSE >= 0.85`, 5-point frontal check, MobileNetV2 mask `th=0.95`, MiniFASNetV2 liveness `th=0.45`, `2.7×` crop). **Sunglasses detection was removed on 2026-11-18.**
- **BullMQ Retry Policy:** Up to `3` attempts (`2000 ms` delay) **only** for `AiServiceUnavailableException` (5xx/network fault). Validation, IP, mask, spoof, and mismatch failures never retry blindly.
- **Realtime Fan-Out:** `AttendanceEventRelay` publishes terminal job outcomes to Redis channel `smart-attendance:attendance:events`. `AttendanceRealtimeService` streams SSE to `GET /attendance/jobs/:jobId/events` (student, 45s auto-close) and `GET /attendance/sessions/:sessionId/live` (lecturer). `GET /attendance/jobs/:jobId/status` remains as a student polling fallback.

## 3. Data Layer (PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3)

Source of truth: [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma). All primary keys use native `uuidv7()` (except `system_configurations.config_id` which is `VARCHAR(500)`). Static ERD references are in [`docs/database/`](../database/).

| Domain | Tables (17 total) | Special Types / Indexes |
| --- | --- | --- |
| Identity & Access | `role`, `user`, `student_profile`, `lecturer_profile` | `student_profile.face_embedding vector(512)` with HNSW (`m=16, ef_construction=64`), `matrix_version` (default `1`) |
| Academic Structure | `semester`, `subject`, `class_section`, `section_schedule`, `enrollment` | Unique `(student_id, section_id)`, `CHECK (credit > 0)`, date/time order checks |
| Campus Infrastructure | `room`, `allowed_network` | `room.location geography(Point,4326)` with GiST index, `CHECK (radius > 0)` |
| Attendance & Lifecycle | `class_session`, `attendance`, `attendance_details`, `attendance_dispute` | `attendance.verification_summary JSONB`, `attendance_details.student_location geography(Point,4326)` GiST |
| Config & Audit | `system_configurations`, `audit_logs` | `audit_logs.payload_details JSONB`; `system_configurations` currently has no HTTP CRUD API |

## 4. Background Automation (`Asia/Ho_Chi_Minh`)

All 4 NestJS cron jobs use distributed locking via `RedisLockService`:
- **`SessionGenerationJob`** (`0 2 * * *`): Nightly session creation from `section_schedule`.
- **`AttendanceImageCleanupJob`** (`0 3 * * 0`): Deletes AES-256-GCM `.enc` check-in photos for closed semesters (`semesterEndDate < today - graceDays AND isActive = false`), marking `image_path = '[PURGED_BY_RETENTION_POLICY]'`. Never deletes `storage/biometrics/`.
- **`SessionStatusUpdateJob`** (`*/5 * * * *`): Transitions `scheduled → ongoing → completed` (recovers missed windows after downtime; leaves `cancelled` immutable).
- **`AttendanceFinalizationJob`** (`* * * * *`): Auto-finalizes expired sessions past `startTime + maxLateMinutes` as `absent` (`CHECKIN_EXPIRED`) using Serializable transactions while preserving `present`, `late`, `excused`, `MANUAL`, and pending face reviews.

## 5. Frontend Architecture Summary

- **Route groups:** `(desktop)/admin` (10 pages), `(desktop)/lecturer` (7 pages), `(mobile)/student` (6 pages), plus `/`, `/login`, `/forgot-password`, `/unauthorized`.
- **Auth proxy:** `frontend/src/proxy.ts` (Next.js 16 convention, exports `proxy as middleware`) checks cookie presence and redirects cross-role requests.
- **Data access:** Single-origin `/api/*` rewrite in `frontend/next.config.ts` → `BACKEND_URL`, Axios `withCredentials`, automatic silent refresh on `401`.
- **Edge & Reporting:** MediaPipe BlazeFace detects face presence and crops 1:1 square images prior to upload; ExcelJS builds `.xlsx` reports strictly client-side.
- **Localization:** `next-intl` (`NEXT_LOCALE` cookie, `vi`/`en`) on frontend; `nestjs-i18n` (`Accept-Language`, fallback `vi`) on backend.
