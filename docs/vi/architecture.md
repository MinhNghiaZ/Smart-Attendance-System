> 🌐 Ngôn ngữ: [English](../architecture/architecture.md) | **Tiếng Việt**

# Kiến Trúc Hệ Thống

Tài liệu này phản ánh **mã nguồn `main` phiên bản v1.0 đã kiểm chứng**. Các bản thiết kế cũ nằm trong [`docs/archive/`](../archive/README.md).

---

## 1. Kiến Trúc Đa Dịch Vụ Tổng Thể

```mermaid
flowchart LR
    Client["PWA Sinh viên /<br/>Web Giảng viên & Admin"] -->|HTTPS + Cookie HttpOnly| Proxy["Nginx + Cloudflare<br/>(Real IP + SSE không buffer)"]
    Proxy --> FE["attendance-frontend<br/>Next.js 16 (:3000)<br/>src/proxy.ts + Rewrite /api/*"]
    FE -->|REST + SSE| BE["attendance-backend<br/>NestJS 11 + Prisma 7 (:3001)<br/>Guards + BullMQ"]
    BE -->|Queues / Locks / Cache /<br/>SSE PubSub| Redis["attendance-redis<br/>Redis 7 Alpine (:6379)"]
    BE -->|PostGIS + pgvector<br/>17 bảng UUIDv7| DB["vector-geo-db<br/>PostgreSQL 18 (:5432)"]
    BE -->|Chỉ inference-net<br/>X-AI-Service-Key| AI["smart-attendance-ai<br/>FastAPI + ONNX CPU (:8000)"]
    BE -.->|AES-256-GCM .enc<br/>+ matrix_v1.bin| Vol["biometric-storage<br/>/app/storage"]
```

- **`internal-net`:** Kết nối `frontend`, `backend`, `db`, `redis`.
- **`inference-net`:** Mạng cầu nối tách biệt chỉ cho phép `backend` gọi `ai-service` (không mở cổng host `8000` ở production).
- **Volumes:** `pgdata`, `redisdata`, `insightface-models` (`/root/.insightface`), `biometric-storage` (`/app/storage`).

## 2. Luồng Điểm Danh 3 Lớp Thích Ứng, Tự Đăng Ký & Duyệt Khuôn Mặt

```mermaid
flowchart TD
    S["PWA Sinh viên<br/>MediaPipe cắt 1:1 + VirtualCameraGuard + GPS"] -->|POST /attendance/check-in| Q["202 Accepted + jobId<br/>BullMQ (concurrency=2)"]
    Q --> L1{"Lớp 1: IP trường<br/>allowed_network CIDR"}
    L1 -->|Không hợp lệ| R1["Từ chối ngay<br/>[AUTO] IP_NOT_ALLOWED"]
    L1 -->|Hợp lệ| P{"Đã có face_embedding<br/>trong student_profile?"}

    P -->|NULL: Lần đầu| AR["AI: Chính diện + Khẩu trang (<0.95) + Liveness (>=0.45)<br/>Mã hóa AES-256-GCM + M*e<br/>Ghi Có mặt/Trễ [FIRST_TIME_AUTO_REGISTER]"]

    P -->|Đã có| L3["Lớp 3: AI /api/faces/verify<br/>SCRFD + Mask + MiniFASNetV2 + ArcFace 512-d<br/>pgvector <=> vs min_confidence (0.70* / 0.65)"]
    L3 -->|Khớp| L2{"Lớp 2: PostGIS ST_DWithin<br/>Phòng học vs GPS"}
    L2 -->|Trong bán kính| OK3["Có mặt / Trễ (3/3)"]
    L2 -->|Ngoài / Thiếu GPS| OK2["Có mặt / Trễ (2/3)<br/>[WARNING] OUT_OF_RANGE + LocationGuideModal"]

    L3 -->|Không khớp| M{"attempt >= 2 &<br/>isReRegistration=true?"}
    M -->|Không| FAIL["Chưa đạt: LOW_SIMILARITY<br/>Cho phép thử lại"]
    M -->|Có + Anti-Bypass Guard| REV["Tạm Có mặt/Trễ<br/>[AUTO] PENDING_FACE_REVIEW"]
    REV -->|Redis Pub/Sub → SSE| UI["FaceReviewQueueModal của GV"]
    UI -->|Chấp nhận| APP["Ghi đè ảnh/vector gốc<br/>[FACE_APPROVED]"]
    UI -->|Từ chối| REJ["Chuyển Vắng mặt<br/>[FACE_REJECTED]"]
```

*`*` `face_recognition.min_confidence` lưu trong `system_configurations` (seed `0.70`, fallback code `0.65`, cache Redis 5 phút).*

- **Lớp 1 (Mạng):** Bắt buộc khớp CIDR trường qua `getClientIp(req)` và `ipaddr.js` (cache Redis).
- **Lớp 2 (GPS):** PostGIS `ST_DWithin` phía server; không bao giờ lộ tọa độ/bán kính phòng về client; cảnh báo mềm khi IP & khuôn mặt đã khớp.
- **Lớp 3 (Sinh trắc học):** FastAPI chạy trong `run_in_threadpool` (SCRFD `640×640`, lọc mặt tiền cảnh `>= 2.5×`, `FACE_TOO_CLOSE >= 0.85`, chính diện 5 điểm mốc, MobileNetV2 `th=0.95`, MiniFASNetV2 `th=0.45`, ArcFace 512-d). **Kiểm tra kính râm đã gỡ ngày 18/11/2026.**
- **Retry BullMQ:** Tối đa `3` lần (`2000 ms`) **chỉ** cho `AiServiceUnavailableException`.
- **SSE thời gian thực:** `AttendanceEventRelay` → Redis channel `smart-attendance:attendance:events` → `AttendanceRealtimeService` đẩy tới `GET /attendance/jobs/:jobId/events` (SV, tự đóng sau 45s) và `GET /attendance/sessions/:sessionId/live` (GV). Polling dự phòng: `GET /attendance/jobs/:jobId/status`.

## 3. Tầng Dữ Liệu (PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3)

Nguồn sự thật: [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma) — **17 bảng**, khóa chính `uuidv7()` gốc (trừ `system_configurations.config_id` là `VARCHAR(500)`):
- **Định danh:** `role`, `user`, `student_profile` (`vector(512)` HNSW `m=16, ef_construction=64`, `matrix_version=1`), `lecturer_profile`.
- **Đào tạo:** `semester`, `subject`, `class_section`, `section_schedule`, `enrollment`.
- **Hạ tầng:** `room` (`geography(Point,4326)` GiST), `allowed_network`.
- **Điểm danh:** `class_session`, `attendance` (`verification_summary JSONB`), `attendance_details` (`geography(Point,4326)` GiST), `attendance_dispute`.
- **Cấu hình & Audit:** `system_configurations` *(chưa có HTTP CRUD API)*, `audit_logs` (`payload_details JSONB`).

## 4. Tự Động Hóa Nền (`Asia/Ho_Chi_Minh`)

Cả 4 cron job dùng `RedisLockService` chống chạy trùng:
- `SessionGenerationJob` (`0 2 * * *`): Sinh buổi học từ lịch định kỳ.
- `AttendanceImageCleanupJob` (`0 3 * * 0`): Xóa ảnh `.enc` trong `storage/attendance/` cho học kỳ đã đóng (`[PURGED_BY_RETENTION_POLICY]`), không đụng `storage/biometrics/`.
- `SessionStatusUpdateJob` (`*/5 * * * *`): Đồng bộ trạng thái buổi học (bỏ qua `cancelled`).
- `AttendanceFinalizationJob` (`* * * * *`): Tự chốt `absent` (`CHECKIN_EXPIRED`) sau `startTime + maxLateMinutes` bằng transaction `Serializable`.

## 5. Tổng Quan Kiến Trúc Frontend

- Nhóm route: `(desktop)/admin` (10 trang), `(desktop)/lecturer` (7 trang), `(mobile)/student` (6 trang), công khai (`/`, `/login`, `/forgot-password`, `/unauthorized`).
- Proxy guard: `frontend/src/proxy.ts` (Next.js 16) bảo vệ prefix theo vai trò qua cookie; RBAC thật nằm ở backend.
- Rewrite `/api/*` → `BACKEND_URL` trong `frontend/next.config.ts`; ExcelJS xuất báo cáo phía client; `next-intl` đọc cookie `NEXT_LOCALE` (`vi`/`en`).
