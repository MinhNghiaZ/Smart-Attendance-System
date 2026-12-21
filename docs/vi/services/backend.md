> 🌐 Ngôn ngữ: [English](../../../backend/README.md) | **Tiếng Việt**

# Backend Service (`attendance-backend`)

Dịch vụ lõi NestJS 11 + Prisma 7 của Smart Attendance System. Phụ trách xác thực, phân quyền RBAC, dữ liệu đào tạo, kiểm tra IP/CIDR trường, định vị GPS PostGIS, lưu trữ ảnh sinh trắc học mã hóa, biến đổi vector trực giao, hàng đợi bất đồng bộ BullMQ, luồng SSE qua Redis Pub/Sub, nhật ký kiểm toán và 4 cron job có khóa phân tán.

## Cấu Trúc Thư Mục

```text
backend/
├── docker/               # Dockerfile tùy chỉnh PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3
├── prisma/
│   ├── schema.prisma     # Nguồn sự thật cho toàn bộ 17 bảng & enum (uuidv7() gốc)
│   ├── migrations/       # Migration SQL (có CHECK constraint, GiST & HNSW index thêm tay)
│   └── seed.ts           # Script seed dữ liệu mẫu (idempotent)
├── prisma.config.ts      # Cấu hình Prisma 7 (DATABASE_URL, nạp dotenv)
├── docker-entrypoint.sh  # Tự chạy `prisma migrate deploy` + seed nếu DB trống
├── src/
│   ├── app.module.ts     # Module gốc & thứ tự global guard
│   ├── main.ts           # Helmet, body parser 10MB, CORS, trust proxy, Swagger /api/docs
│   ├── generated/prisma/ # Prisma 7 CJS client đã commit
│   ├── i18n/{en,vi}/     # Bộ dịch nestjs-i18n (mặc định: vi)
│   ├── config/           # configuration.ts & kiểm tra env.validation.ts
│   ├── common/           # HttpExceptionFilter, ValidationPipe, getClientIp, OrthogonalTransformService
│   ├── auth/             # Login, Google OAuth, OTP 2FA, quên/đổi mật khẩu, JWT cookies, guards
│   ├── users/            # /users (Admin) & /students (Giảng viên tạo/reset SV)
│   ├── biometrics/       # /biometrics register/image/delete + lưu trữ AES-256-GCM
│   ├── ai-client/        # HTTP client gọi FastAPI /api/faces/verify (X-AI-Service-Key)
│   ├── face-recognition/ # So khớp pgvector 1:1 cosine + cache min_confidence trên Redis
│   ├── geofencing/       # Kiểm tra khoảng cách PostGIS ST_DWithin
│   ├── network/          # CRUD dải CIDR /networks + khớp ipaddr.js (cache Redis)
│   ├── attendance/       # BullMQ producer, processor, SSE relay/streams, duyệt khuôn mặt
│   ├── disputes/         # Khiếu nại điểm danh (khi duyệt → excused)
│   ├── dashboard/        # Dashboard 3 vai trò + /lecturer/timetable (dời/hủy/dạy bù)
│   ├── class-sections/   # Lớp học phần, ghi danh, import Excel & tải template
│   ├── section-schedules/# Lịch học định kỳ & sinh buổi học thủ công
│   ├── semesters/, subjects/, rooms/ # CRUD dữ liệu nền (phòng học PostGIS)
│   ├── audit-logs/       # API nhật ký kiểm toán (chỉ Admin)
│   ├── mail/             # Gửi email SMTP (2FA, quên mật khẩu)
│   └── jobs/             # 4 cron task + RedisLockService
└── test/                 # Bộ test E2E với PostgreSQL/Redis thật
```

## Lưu Ý Kiến Trúc & Các "Bẫy" Kỹ Thuật

### 1. Thứ tự Guard toàn cục (`src/app.module.ts`)
1. `ThrottlerGuard` — Toàn cục `100 req / 60s` (`THROTTLE_LIMIT` / `THROTTLE_TTL_MS`); login/google `5 req / 60s`; check-in & biometrics `10 req / 60s`.
2. `JwtAuthGuard` — Đọc `access_token` từ cookie `HttpOnly` (hoặc header Bearer). Dùng `@Public()` để bỏ qua.
3. `RolesGuard` — Kiểm tra metadata `@Roles(...)` trên controller hoặc method.

### 2. Lưu ý Prisma 7
- **Không đặt `url` trong `schema.prisma`:** `DATABASE_URL` nằm ở `prisma.config.ts`.
- **Giữ nguyên `provider = "prisma-client"` và `moduleFormat = "cjs"`** để tương thích CommonJS của NestJS.
- **Generated client được commit** tại `src/generated/prisma/`. Sau mọi thay đổi schema, chạy `npx prisma generate` và rebuild `dist/`.
- **Cột `Unsupported` của PostGIS/pgvector:** `student_profile.face_embedding`, `room.location`, `attendance_details.student_location` không có trong type Prisma. Đọc dùng `$queryRaw`, ghi vào cột geography `NOT NULL` dùng `$executeRaw`.
- **Khóa chính `uuidv7()` gốc:** Bắt buộc **PostgreSQL 18**. Trong DTO dùng `@IsUUID()`, không dùng `@IsUUID(4)`.
- **Index/Constraint thêm tay:** Giữ nguyên các `CHECK`, GiST index và HNSW index (`m=16, ef_construction=64`) trong SQL migration khi chỉnh sửa.

### 3. Bảo vệ sinh trắc học & Ma trận trực giao
- Ảnh đăng ký và ảnh điểm danh được mã hóa **AES-256-GCM** bằng `BIOMETRIC_ENCRYPTION_KEY` (64 ký tự hex), kiểm tra magic bytes JPEG/PNG/WebP trước khi gửi sang AI.
- `OrthogonalTransformService` (`src/common/crypto/orthogonal-transform.service.ts`) sinh ma trận trực giao `512×512` từ `EMBEDDING_TRANSFORM_SECRET` và lưu cố định ra `matrix_v1.bin` (2 MB Float64) tại `BIOMETRIC_STORAGE_PATH` để tránh sai số trôi dấu phẩy động.
- **Không đổi hoặc làm mất `BIOMETRIC_ENCRYPTION_KEY` / `EMBEDDING_TRANSFORM_SECRET`** sau khi đã có dữ liệu đăng ký thật nếu chưa có kế hoạch di trú.

### 4. BullMQ, SSE & Kênh thời gian thực
- Prefix: `smart-attendance`, queue: `attendance`, job: `submit-attendance`, concurrency: `2`, retry: `3` (delay `2000 ms`, **chỉ** retry `AiServiceUnavailableException`).
- `AttendanceEventRelay` phát kết quả kết thúc lên kênh Redis `smart-attendance:attendance:events`.
- `AttendanceRealtimeService` đẩy SSE qua `GET /attendance/jobs/:jobId/events` (sinh viên, tự đóng sau 45s) và `GET /attendance/sessions/:sessionId/live` (giảng viên). Endpoint polling dự phòng là `GET /attendance/jobs/:jobId/status`.

### 5. Bốn Cron Job (`src/jobs/tasks/`, múi giờ `Asia/Ho_Chi_Minh`)
Mọi job đều dùng khóa phân tán qua `RedisLockService`:

| Job | Lịch mặc định | Chức năng |
| --- | --- | --- |
| `SessionGenerationJob` | `0 2 * * *` (02:00 hằng ngày) | Sinh `class_session` từ lịch học định kỳ (idempotent qua unique `(schedule_id, session_date)`). |
| `AttendanceImageCleanupJob` | `0 3 * * 0` (03:00 Chủ nhật) | Xóa file `.enc` trong `storage/attendance/` của học kỳ đã đóng, đổi `image_path` thành `'[PURGED_BY_RETENTION_POLICY]'`. **Không bao giờ xóa `storage/biometrics/`.** |
| `SessionStatusUpdateJob` | `*/5 * * * *` | Đồng bộ `scheduled → ongoing → completed` (hỗ trợ bù khi downtime); bỏ qua `cancelled`. |
| `AttendanceFinalizationJob` | `* * * * *` | Tự chốt `absent` (`CHECKIN_EXPIRED`) sau `startTime + maxLateMinutes` bằng transaction `Serializable`; giữ nguyên `present`, `late`, `excused`, `MANUAL` và ca chờ duyệt mặt. |

### 6. Ngưỡng & Khung giờ mặc định
- Khung giờ: `earlyBufferMinutes = 10`, `gracePeriodMinutes = 15`, `maxLateMinutes = 30` (ghi đè được theo `class_section` hoặc `class_session`).
- Ngưỡng khớp mặt: `system_configurations['face_recognition.min_confidence']` (seed `0.70`, fallback code `0.65`, cache Redis 5 phút). Bảng `system_configurations` hiện **chưa có HTTP CRUD API**, đang quản lý qua DB/seed.
- Ngưỡng khẩu trang: `MASK_THRESHOLD_REGISTER=0.95`, `MASK_THRESHOLD_CHECKIN=0.95`.

## Biến Môi Trường Bắt Buộc (`backend/.env`)

Được kiểm tra bằng `src/config/env.validation.ts` khi khởi động. Sao chép từ [`backend/.env.example`](../../../backend/.env.example). Chi tiết danh sách đầy đủ và hướng dẫn sinh khóa xem tại [`docs/vi/DEPLOYMENT.md`](../DEPLOYMENT.md).

## Lệnh Thường Dùng (chạy trong `backend/`)

```sh
npm ci                                            # Cài đặt dependency
npx prisma generate                               # Tạo lại Prisma 7 client
npx prisma migrate dev                            # Chạy migration ở môi trường dev
npx prisma migrate deploy                         # Chạy migration ở môi trường prod
npx prisma db seed                                # Seed dữ liệu mẫu (admin / SeedPass@2025)
npm run start:dev                                 # Chạy chế độ watch cổng 3001
npm run build                                     # Biên dịch ra dist/
npm run lint                                      # ESLint kèm --fix
node node_modules/jest/bin/jest.js --runInBand    # Unit test (khớp CI)
npm run test:cov                                  # Unit test kèm coverage
npm run test:e2e                                  # E2E DB + Redis thật (cần dữ liệu seed)
```

Xem đặc tả API đầy đủ tại [`docs/vi/api_design.md`](../api_design.md).
