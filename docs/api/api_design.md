> 🌐 Language: **English** | [Tiếng Việt](../vi/api_design.md)

# API Specification (REST, SSE & Internal AI)

Verified endpoint reference for **Smart Attendance System v1.0** covering all **17 NestJS controllers** (`http://localhost:3001`, proxied via `/api/*` on the frontend) and **2 internal FastAPI endpoints** (`http://ai-service:8000` on `inference-net`).

Interactive OpenAPI documentation is available locally at **`http://localhost:3001/api/docs`**.

---

## 1. Conventions & Authentication

- **Auth Transport:** `HttpOnly` cookies (`access_token`, `refresh_token`) set by `/auth/login`, `/auth/google`, `/auth/2fa/verify`, and `/auth/refresh`. `Authorization: Bearer <token>` is also accepted by Swagger/API tests.
- **Default-Deny RBAC:** Global guard order is `ThrottlerGuard` (`100 req/60s`) → `JwtAuthGuard` → `RolesGuard`. Only `@Public()` endpoints skip auth.
- **Untrusted Client:** `studentId` / `lecturerId` are always extracted from JWT `req.user.sub`. Room coordinates & radius are never exposed in responses.
- **Localization:** Pass `Accept-Language: en` or `vi` (backend fallback: `vi`).
- **Standard Error Shape (`HttpExceptionFilter`):**
  ```json
  { "error": { "code": "FACE_NOT_MATCHED", "message": "...", "details": {} } }
  ```

## 2. Backend REST & SSE Endpoints (17 Controllers)

### 2.1 Root & Authentication (`/`, `/auth`)
| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Service health check |
| `POST` | `/auth/login` | Public | `5 req/60s` throttle; sets cookies (or triggers 2FA OTP) |
| `POST` | `/auth/google` | Public | `5 req/60s` throttle; Google OAuth token verification |
| `POST` | `/auth/2fa/verify` | Public | Verify Email OTP code |
| `POST` | `/auth/2fa/resend` | Public | Resend Email OTP |
| `POST` | `/auth/forgot-password` | Public | Request password reset email |
| `POST` | `/auth/reset-password` | Public | Reset password with token |
| `POST` | `/auth/refresh` | Public | Rotate refresh token (revoked tokens rejected) |
| `POST` | `/auth/logout` | All roles | Blacklists token in Redis & clears cookies |
| `GET` | `/auth/me` | All roles | Current authenticated user profile |
| `POST` | `/auth/change-password` | All roles | Update password (invalidates stale refresh tokens) |
| `PATCH` | `/auth/2fa/toggle` | `admin`, `lecturer` | Toggle Email 2FA |

### 2.2 Biometrics (`/biometrics`)
| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/biometrics/register` | `student`, `admin` | `10 req/60s`; `multipart/form-data` (`file` ≤ 5 MB, JPEG/PNG/WebP magic-byte checked). Optional `?studentId=<UUID>` for Admin. |
| `GET` | `/biometrics/image/:studentId` | `student` (self), `admin`, `lecturer` (enrolled) | Streams decrypted reference image with `Cache-Control: no-store, private` |
| `DELETE` | `/biometrics/:studentId` | `admin`, `lecturer` (enrolled) | Deletes embedding vector, metadata, and encrypted `.enc` file |

### 2.3 Attendance & Realtime SSE (`/attendance`)
| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/attendance/check-in` | `student` | `10 req/60s`; returns **`202 Accepted`** `{ jobId, ... }` |
| `GET` | `/attendance/jobs/:jobId/status` | `student` | Polling fallback for BullMQ job status |
| `SSE` | `/attendance/jobs/:jobId/events` | `student` | Real-time job outcome (ownership checked, 45s auto-close) |
| `GET` | `/attendance/sessions/today` | `student` | Today's sessions + check-in status |
| `GET` | `/attendance/history` | `student` | Personal attendance history |
| `GET` | `/attendance/sessions/:sessionId` | `admin`, `lecturer` | Session roster & verification telemetry |
| `SSE` | `/attendance/sessions/:sessionId/live` | `lecturer` | Live attendance & `face-reregister-pending` stream |
| `PATCH` | `/attendance/sessions/:sessionId/records` | `admin`, `lecturer` | Batch manual override (preserves historical error tags) |
| `PATCH` | `/attendance/sessions/:sessionId/controls` | `admin`, `lecturer` | Toggle Layer 1/2/3 flags & session time windows |
| `GET` | `/attendance/sessions/:sessionId/pending-face-reviews` | `admin`, `lecturer` | Pending re-registration review queue (excludes `MANUAL`) |
| `POST` | `/attendance/sessions/:sessionId/face-reviews/:attendanceId/approve` | `admin`, `lecturer` | Overwrite reference profile (`[FACE_APPROVED]`) |
| `POST` | `/attendance/sessions/:sessionId/face-reviews/:attendanceId/reject` | `admin`, `lecturer` | Reject & mark `absent` (`[FACE_REJECTED]`) |
| `PATCH` | `/attendance/:attendanceId` | `admin`, `lecturer` | Single manual override (preserves historical error tags) |
| `GET` | `/attendance/:attendanceId/image` | `student` (self), `admin`, `lecturer` | Decrypt & stream check-in photo |

**`POST /attendance/check-in` Request Body (`SubmitAttendanceDto`):**
```json
{
  "sessionId": "<UUIDv7>",
  "gpsLat": 11.0528,
  "gpsLng": 106.6669,
  "imageBase64": "<cropped-1x1-base64>",
  "isReRegistration": false
}
```
*All fields except `sessionId` are optional (depending on session validation toggles and GPS availability). `checkInMethod` and `note` are optional validated fields. `studentId` is NEVER accepted in the body.*

### 2.4 Disputes (`/disputes`)
| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/disputes` | All roles | Scoped by role |
| `POST` | `/disputes` | `student` | Submit attendance review request (blocks duplicate pending) |
| `PATCH` | `/disputes/:id` | `admin`, `lecturer` | Approve (**sets status to `excused`**) or reject |

### 2.5 Dashboards & Lecturer Timetable (`/dashboard`, `/lecturer`, `/lecturer/timetable`)
| Method | Path | Access |
| --- | --- | --- |
| `GET` | `/dashboard/admin/stats` (alias `admin-stats`), `/dashboard/admin/active-classes` | `admin` |
| `GET` | `/dashboard/lecturer/stats` (alias `lecturer-stats`), `/dashboard/lecturer/today-sessions`, `/lecturer/sessions/today` | `lecturer` |
| `GET` | `/dashboard/student/stats` (alias `student-stats`) | `student` |
| `GET` | `/lecturer/timetable/schedules`, `/sessions`, `/schedules/:id` | `lecturer` |
| `PATCH` | `/lecturer/timetable/sessions/:id/reschedule`, `/sessions/:id/cancel` | `lecturer` |
| `POST` | `/lecturer/timetable/sessions/makeup` | `lecturer` |

### 2.6 Academic Structure, Users, Infrastructure & Audit
| Controller | Endpoints & Access |
| --- | --- |
| `/class-sections` | `POST /`, `DELETE /:id` (`admin`); `GET /`, `GET /:id`, `GET /:sectionId/schedules`, `GET /:id/sessions` (all roles); `GET /import-template`, `PATCH /:id`, `GET /:id/students`, `POST /:id/enrollments`, `DELETE /:id/enrollments/:studentId`, `POST /:id/import-students-excel` (`admin`, `lecturer`) |
| `/section-schedules` | `POST /`, `PATCH /:id`, `POST /:id/generate-sessions`, `DELETE /:id` (`admin`, `lecturer`) |
| `/rooms` | `GET /options` (`admin`, `lecturer`); `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` (`admin`) |
| `/networks` | `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` (`admin`) |
| `/semesters` | `GET /`, `GET /:id` (all roles); `POST /`, `PATCH /:id`, `PATCH /:id/status`, `DELETE /:id` (`admin`) |
| `/subjects` | `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` (`admin`) |
| `/users` | `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/reset-password`, `DELETE /:id` (`admin`) |
| `/students` | `POST /accounts`, `POST /:studentId/reset-password` (`lecturer`) |
| `/audit-logs` | `GET /` (`admin`) |

> **Note:** The `system_configurations` table (e.g., `face_recognition.min_confidence = 0.70`) currently has **no HTTP CRUD controller**; updates are performed directly in PostgreSQL and tracked as a Phase-2 item in [`docs/ROADMAP.md`](../ROADMAP.md).

## 3. Internal AI Service (`http://ai-service:8000`, `inference-net` only)

| Method | Path | Auth | Response / Error Codes |
| --- | --- | --- | --- |
| `GET` | `/health` | None (internal) | `{ status: "ok", model, antispoof, mask_detector }` |
| `POST` | `/api/faces/verify` | Header `X-AI-Service-Key` | `multipart/form-data` (`file` ≤ 5 MB) → `200`: `{ is_real, real_score, fake_score, mask_score, embedding[512], bbox }` |

AI error codes: `400 NO_FACE_DETECTED`, `400 MULTIPLE_FACES_DETECTED`, `400 FACE_TOO_CLOSE`, `400 FACE_NOT_FRONTAL`, `400 MASK_DETECTED` (`mask_score >= 0.95` on liveness failure), `403 SPOOF_DETECTED`, `401 Unauthorized`, `413` (> 5 MB), `422` (missing file), `500` (retryable by BullMQ). *(Note: `SUNGLASSES_DETECTED` was removed on 2026-11-18.)*

## 4. Core Backend/Frontend Error Code Matrix

| Code | HTTP | Meaning |
| --- | --- | --- |
| `INVALID_CREDENTIALS`, `UNAUTHORIZED`, `TOKEN_EXPIRED` | `401` | Invalid credentials, missing/expired/revoked session |
| `ACCOUNT_LOCKED`, `FORBIDDEN` | `403` | Disabled account or insufficient role/ownership |
| `NOT_FOUND`, `SESSION_NOT_FOUND` | `404` | Missing resource or class session |
| `TIMEOUT` | `408` | Request timed out |
| `ALREADY_CHECKED_IN` | `409` | Duplicate attendance/dispute conflict |
| `FILE_TOO_LARGE` / `PAYLOAD_TOO_LARGE` | `413` | Upload exceeds 5 MB (biometrics) / 10 MB (body) |
| `VALIDATION_ERROR`, `INVALID_FILE_TYPE` | `400`/`422` | Schema or magic-byte check failure |
| `TOO_MANY_REQUESTS` | `429` | Rate limiter triggered |
| `IP_NOT_ALLOWED` | Job note | Layer 1 rejected off-campus IP |
| `OUT_OF_RANGE` | Job warning | Layer 2 GPS drift warning (soft acceptance if IP + Face pass) |
| `LOW_SIMILARITY` / `FACE_NOT_MATCHED` | Job note / `422` | Cosine similarity below threshold |
| `CHECKIN_EXPIRED` | Job note | Finalized `absent` by cron after `startTime + maxLateMinutes` |
| `SERVER_ERROR` | `500+` | Generic sanitized server error |
