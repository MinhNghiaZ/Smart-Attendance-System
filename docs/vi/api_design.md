> 🌐 Ngôn ngữ: [English](../api/api_design.md) | **Tiếng Việt**

# Đặc Tả API (REST, SSE & AI Nội Bộ)

Bảng tham chiếu endpoint đã kiểm chứng cho **Smart Attendance System v1.0**, gồm **17 NestJS controller** (`http://localhost:3001`, proxy qua `/api/*` ở frontend) và **2 endpoint FastAPI nội bộ** (`http://ai-service:8000` trên `inference-net`).

Tài liệu OpenAPI tương tác xem tại **`http://localhost:3001/api/docs`**.

---

## 1. Quy Ước & Xác Thực

- **Xác thực:** Cookie `HttpOnly` (`access_token`, `refresh_token`) được đặt bởi `/auth/login`, `/auth/google`, `/auth/2fa/verify`, `/auth/refresh` (cũng hỗ trợ `Authorization: Bearer <token>` khi test qua Swagger).
- **RBAC mặc định chặn:** Thứ tự guard `ThrottlerGuard` (`100 req/60s`) → `JwtAuthGuard` → `RolesGuard`. Chỉ `@Public()` được bỏ qua xác thực.
- **Không tin dữ liệu client:** `studentId`/`lecturerId` luôn lấy từ JWT `req.user.sub`; tọa độ và bán kính phòng không bao giờ trả về client.
- **Đa ngôn ngữ:** Header `Accept-Language: vi` hoặc `en` (mặc định backend: `vi`).
- **Định dạng lỗi chuẩn:** `{ "error": { "code": "...", "message": "...", "details": {} } }`.

## 2. Backend REST & SSE Endpoints (17 Controllers)

Danh sách route chi tiết (đồng bộ 100% với code):

| Nhóm | Route & Quyền |
| --- | --- |
| **Root (`/`)** | `GET /` (Public — health) |
| **Auth (`/auth`)** | Public: `POST login`, `google` (`5 req/60s`), `2fa/verify`, `2fa/resend`, `forgot-password`, `reset-password`, `refresh`. Mọi role: `POST logout`, `GET me`, `POST change-password`. `admin`/`lecturer`: `PATCH 2fa/toggle`. |
| **Biometrics (`/biometrics`)** | `POST register` (`student`, `admin`; `10 req/60s`, ≤ 5 MB), `GET image/:studentId` (`student` chính chủ, `admin`, `lecturer` lớp dạy), `DELETE :studentId` (`admin`, `lecturer` lớp dạy). |
| **Attendance (`/attendance`)** | `student`: `POST check-in` (**`202 Accepted`**, `10 req/60s`), `GET jobs/:jobId/status` (polling), `SSE jobs/:jobId/events`, `GET sessions/today`, `GET history`. `admin`/`lecturer`: `GET sessions/:sessionId`, `PATCH sessions/:sessionId/records`, `PATCH sessions/:sessionId/controls`, `GET sessions/:sessionId/pending-face-reviews`, `POST sessions/:sessionId/face-reviews/:attendanceId/approve`, `POST sessions/:sessionId/face-reviews/:attendanceId/reject`, `PATCH :attendanceId`. `lecturer`: `SSE sessions/:sessionId/live`. Cả 3 (có check quyền): `GET :attendanceId/image`. |
| **Disputes (`/disputes`)** | `GET /` (mọi role, lọc theo quyền), `POST /` (`student`), `PATCH /:id` (`admin`, `lecturer` — duyệt chuyển sang **`excused`**). |
| **Dashboard & Lịch dạy** | `admin`: `GET /dashboard/admin/stats` (`admin-stats`), `GET /dashboard/admin/active-classes`. `lecturer`: `GET /dashboard/lecturer/stats` (`lecturer-stats`), `GET /dashboard/lecturer/today-sessions`, `GET /lecturer/sessions/today`, `GET /lecturer/timetable/{schedules,sessions,schedules/:id}`, `PATCH /lecturer/timetable/sessions/:id/{reschedule,cancel}`, `POST /lecturer/timetable/sessions/makeup`. `student`: `GET /dashboard/student/stats` (`student-stats`). |
| **Class Sections (`/class-sections`)** | `admin`: `POST /`, `DELETE /:id`. Mọi role: `GET /`, `GET /:id`, `GET /:sectionId/schedules`, `GET /:id/sessions`. `admin`/`lecturer`: `GET /import-template`, `PATCH /:id`, `GET /:id/students`, `POST /:id/enrollments`, `DELETE /:id/enrollments/:studentId`, `POST /:id/import-students-excel`. |
| **Schedules (`/section-schedules`)** | `admin`/`lecturer`: `POST /`, `PATCH /:id`, `POST /:id/generate-sessions`, `DELETE /:id`. |
| **Rooms (`/rooms`)** | `admin`/`lecturer`: `GET /options`. `admin`: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`. |
| **Networks (`/networks`)** | `admin`: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`. |
| **Semesters (`/semesters`)** | Mọi role: `GET /`, `GET /:id`. `admin`: `POST /`, `PATCH /:id`, `PATCH /:id/status`, `DELETE /:id`. |
| **Subjects (`/subjects`)** | `admin`: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`. |
| **Users (`/users`)** | `admin`: `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/reset-password`, `DELETE /:id`. |
| **Students (`/students`)** | `lecturer`: `POST /accounts`, `POST /:studentId/reset-password`. |
| **Audit Logs (`/audit-logs`)** | `admin`: `GET /`. |

> Bảng `system_configurations` (`face_recognition.min_confidence = 0.70`) hiện **chưa có HTTP CRUD controller**; xem kế hoạch Phase 2 tại [`docs/vi/ROADMAP.md`](ROADMAP.md).

**Payload `POST /attendance/check-in` (`SubmitAttendanceDto`):**
`{ sessionId, gpsLat?, gpsLng?, imageBase64?, isReRegistration?, checkInMethod?, note? }`. Không bao giờ truyền `studentId` trong body.

## 3. AI Service Nội Bộ (`http://ai-service:8000`, chỉ `inference-net`)

- `GET /health` — không cần khóa, kiểm tra trạng thái model.
- `POST /api/faces/verify` — bắt buộc header `X-AI-Service-Key`, `multipart/form-data` (`file` ≤ 5 MB).
  - Thành công (`200`): `{ is_real, real_score, fake_score, mask_score, embedding[512], bbox }`.
  - Lỗi: `400 NO_FACE_DETECTED`, `MULTIPLE_FACES_DETECTED`, `FACE_TOO_CLOSE`, `FACE_NOT_FRONTAL`, `MASK_DETECTED` (`mask_score >= 0.95` khi liveness fail), `403 SPOOF_DETECTED`, `401 Unauthorized`, `413` (> 5 MB), `422` (thiếu file), `500` (BullMQ retry).
  - *(Ghi chú: mã `SUNGLASSES_DETECTED` đã gỡ ngày 18/11/2026.)*

## 4. Bảng Mã Lỗi Chính

Xem ma trận mã lỗi song ngữ đầy đủ tại [`docs/api/api_design.md`](../api/api_design.md#4-core-backendfrontend-error-code-matrix).
