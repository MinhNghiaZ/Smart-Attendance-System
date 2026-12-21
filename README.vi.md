> 🌐 Ngôn ngữ: [English](README.md) | **Tiếng Việt**

# Hệ Thống Điểm Danh Thông Minh (Smart Attendance System)

[![CI](https://github.com/MinhNghiaZ/Smart-Attendance-System/actions/workflows/ci.yml/badge.svg)](https://github.com/MinhNghiaZ/Smart-Attendance-System/actions/workflows/ci.yml)

**Smart Attendance System** là nền tảng điểm danh đa yếu tố thích ứng dành cho trường đại học, phát triển tại Đại học Quốc tế Miền Đông (EIU) phục vụ sinh viên, giảng viên và quản trị viên. Hệ thống kết hợp kiểm tra dải mạng IP/CIDR khuôn viên trường, định vị GPS PostGIS, xác minh sinh trắc học khuôn mặt phi trạng thái (chống giả mạo, phát hiện khẩu trang, embedding ArcFace 512 chiều), hàng đợi bất đồng bộ BullMQ và cập nhật thời gian thực qua Server-Sent Events (SSE).

Kho mã nguồn này đã được chuẩn hóa tài liệu song ngữ (`EN` / `VI`) để **bàn giao v1.0 và phát triển tiếp Phase 2**. Nhóm kế thừa nên đọc trước [Tài liệu Bàn giao](docs/vi/HANDOVER.md) và [Lộ trình Phase 2](docs/vi/ROADMAP.md).

---

## Kiến Trúc Hệ Thống

```mermaid
flowchart LR
    Client["PWA Sinh viên /<br/>Web Giảng viên & Admin"] -->|HTTPS / Cookie Auth| Proxy["Nginx + Cloudflare<br/>(Real IP + SSE không buffer)"]
    Proxy --> FE["attendance-frontend<br/>Next.js 16 (:3000)<br/>Proxy /api/*"]
    FE -->|REST + SSE| BE["attendance-backend<br/>NestJS 11 + Prisma 7 (:3001)"]
    BE -->|Queues / Locks /<br/>SSE PubSub / Cache| Redis["attendance-redis<br/>Redis 7 Alpine (:6379)"]
    BE -->|PostGIS + pgvector<br/>17 bảng UUIDv7| DB["vector-geo-db<br/>PostgreSQL 18 (:5432)"]
    BE -->|inference-net<br/>X-AI-Service-Key| AI["smart-attendance-ai<br/>FastAPI + ONNX CPU (:8000)"]
```

| Dịch vụ | Container | Công nghệ | Cổng mặc định | Mạng Docker |
| --- | --- | --- | --- | --- |
| [`frontend/`](docs/vi/services/frontend.md) | `attendance-frontend` | Next.js 16 (App Router, standalone, Turbopack), React 19, Tailwind CSS v4, `next-intl` (`vi`/`en`), Zustand, TanStack Query, ExcelJS, MediaPipe BlazeFace | `3000` (proxy `/api/*` → backend) | `internal-net` |
| [`backend/`](docs/vi/services/backend.md) | `attendance-backend` | NestJS 11, Prisma 7 (`prisma-client`, `cjs`), BullMQ (`smart-attendance`, concurrency `2`), `nestjs-i18n` (fallback `vi`), Swagger `/api/docs`, Helmet | `3001` | `internal-net`, `inference-net` |
| [`ai-service/`](docs/vi/services/ai-service.md) | `smart-attendance-ai` | FastAPI (Python 3.10), ONNX Runtime CPU, InsightFace `buffalo_l` (`detection`, `recognition`), `MiniFASNetV2.onnx`, `mask_detector.onnx` (MobileNetV2), `run_in_threadpool` | `8000` *(chỉ nội bộ; `127.0.0.1:8000` khi dùng override dev)* | `inference-net` |
| Cơ sở dữ liệu | `vector-geo-db` | PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3 (build riêng), khóa chính `uuidv7()` gốc | `5432` | `internal-net` |
| Hàng đợi & Pub/Sub | `attendance-redis` | Redis 7 Alpine (`--requirepass`), BullMQ, blacklist JWT, OTP 2FA, khóa cron phân tán, cache cấu hình, kênh SSE `smart-attendance:attendance:events` | `6379` | `internal-net` |

## Tính Năng Chính

- **Điểm danh 3 lớp thích ứng (Adaptive 3-Layer Check-In):**
  1. **Lớp 1 — Kiểm tra IP/CIDR trường (Bắt buộc):** Đối chiếu IP thật của client với danh sách `allowed_network` đang hoạt động (cache Redis). IP ngoài trường bị từ chối ngay (`IP_NOT_ALLOWED`).
  2. **Lớp 2 — Định vị GPS PostGIS (Cảnh báo mềm):** Kiểm tra `ST_DWithin` phía server (tọa độ và bán kính phòng không bao giờ gửi về client). Nếu IP và khuôn mặt hợp lệ nhưng GPS lệch hoặc timeout trong nhà, hệ thống chấp nhận `present`/`late` kèm cảnh báo `[WARNING] OUT_OF_RANGE` (`2/3` lớp) và mở hướng dẫn `LocationGuideModal`.
  3. **Lớp 3 — Sinh trắc học AI:** Client cắt ảnh 1:1 qua MediaPipe BlazeFace kèm `VirtualCameraGuard` → FastAPI phi trạng thái chạy SCRFD `640×640`, lọc khuôn mặt tiền cảnh chiếm ưu thế (`>= 2.5×`), chặn quá gần `FACE_TOO_CLOSE` (`>= 0.85`), kiểm tra chính diện 5 điểm mốc, chấm điểm khẩu trang MobileNetV2 (`th = 0.95`), chống giả mạo MiniFASNetV2 (`th = 0.45`) và trích xuất embedding ArcFace 512 chiều → NestJS biến đổi bằng `OrthogonalTransformService` (`matrix_v1.bin`) và so khớp 1:1 qua pgvector `<=>` (ngưỡng DB `0.70`, fallback code `0.65`).
- **Tự đăng ký lần đầu & Hàng đợi duyệt khuôn mặt:** Lần điểm danh đầu tiên khi `face_embedding IS NULL` sẽ tự động đăng ký (`[FIRST_TIME_AUTO_REGISTER]`) nếu đạt liveness, khẩu trang và góc mặt. Khi không khớp nhiều lần (`attempt >= 2`), sinh viên được gửi yêu cầu đăng ký lại (`isReRegistration=true`, trạng thái `PENDING_FACE_REVIEW`) đẩy qua SSE tới `FaceReviewQueueModal` của giảng viên.
- **Phân quyền 3 vai trò:**
  - **Sinh viên (Mobile PWA):** Điểm danh, đăng ký khuôn mặt, lịch học hôm nay, lịch sử, gửi khiếu nại, nhận kết quả SSE thời gian thực (có polling dự phòng).
  - **Giảng viên (Desktop):** Bảng điểm danh trực tiếp qua SSE, bật/tắt lớp xác thực và tùy chỉnh khung giờ điểm danh, chỉnh tay giữ nguyên tag lỗi lịch sử, duyệt khuôn mặt chờ xử lý, thời khóa biểu tuần (dời lịch/hủy/dạy bù), duyệt khiếu nại (`excused`), import sinh viên bằng Excel và xuất báo cáo ExcelJS phía client.
  - **Quản trị viên (Desktop):** CRUD dữ liệu nền (người dùng, môn học, học kỳ, phòng học PostGIS, dải mạng CIDR, lớp học phần/lịch học), dashboard tổng quan và nhật ký kiểm toán.
- **Bảo mật & Tự động hóa:** Cookie `HttpOnly` JWT (`access_token` / `refresh_token`) kèm xoay vòng refresh token & blacklist Redis, 2FA Email tùy chọn & Google OAuth, mã hóa ảnh `AES-256-GCM`, xác thực nội bộ `X-AI-Service-Key`, và 4 cron job có khóa Redis (sinh buổi học, đồng bộ trạng thái, tự chốt vắng hết giờ, dọn ảnh điểm danh mã hóa của học kỳ đã đóng).
- **Lưu ý về kiểm tra kính râm:** Module kiểm tra kính râm đã được **gỡ bỏ hoàn toàn ngày 18/11/2026** khỏi AI, backend và frontend do gây dương tính giả với kính cận trong suốt ở buổi pilot thứ 3.

## Khởi Động Nhanh

### Cách A — Chạy toàn bộ bằng Docker Compose

Yêu cầu Docker Engine 24+ và Docker Compose v2. Lần đầu cần Internet để tải package và model InsightFace `buffalo_l` (~300 MB) vào volume `insightface-models`.

1. Sao chép file biến môi trường mẫu và tạo/đồng bộ khóa AI dùng chung:

   ```sh
   cp backend/.env.example backend/.env
   cp ai-service/.env.example ai-service/.env
   python scripts/setup_ai_service_key.py
   ```

2. Điền các biến bắt buộc trong `backend/.env`:
   - `JWT_SECRET` và `JWT_REFRESH_SECRET` (khác nhau, tối thiểu 32 ký tự mỗi biến)
   - `BIOMETRIC_ENCRYPTION_KEY` (64 ký tự hex = 32 bytes)
   - `EMBEDDING_TRANSFORM_SECRET` (tối thiểu 32 ký tự)
   - `REDIS_PASSWORD` (mật khẩu mạnh dùng chung cho Redis và backend)
   - `ALLOWED_ORIGIN` (ví dụ `http://localhost:3000` khi chạy local hoặc domain HTTPS thật)
   - Cấu hình SMTP nếu bật 2FA và quên mật khẩu qua email

3. Build và khởi động cả 5 container:

   ```sh
   docker compose up --build -d
   docker compose logs -f backend ai-service
   ```

4. Mở **http://localhost:3000** (Swagger API: **http://localhost:3001/api/docs**). Khi database trống, `backend/docker-entrypoint.sh` tự chạy `prisma migrate deploy` và nạp dữ liệu mẫu.

> [!CAUTION]
> File `docker-compose.yml` mặc định vẫn mở cổng `3001`, `5432`, và `6379` trên host để tiện phát triển. Khi triển khai production, **bắt buộc chặn firewall hoặc bỏ publish các cổng này** và đổi mật khẩu tài khoản mẫu (`SeedPass@2025`). Xem chi tiết tại [`docs/vi/DEPLOYMENT.md`](docs/vi/DEPLOYMENT.md).

### Cách B — Phát triển kết hợp (Local Hot-Reload)

Yêu cầu **Node.js 22.12+**. Chạy DB, Redis và AI trong Docker; chạy backend và frontend trực tiếp trên máy:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service
```

File override chỉ mở AI ở `127.0.0.1:8000`. Trong `backend/.env`, đặt `DATABASE_URL`, `REDIS_HOST=localhost` và `AI_SERVICE_URL=http://localhost:8000`.

```sh
# Terminal 1 — Backend (http://localhost:3001)
cd backend
npm ci
npx prisma generate
npx prisma migrate dev
npx prisma db seed
npm run start:dev

# Terminal 2 — Frontend (http://localhost:3000)
cd frontend
npm ci
npm run dev
```

## Kiểm Thử & CI

[GitHub Actions CI](.github/workflows/ci.yml) chạy trên `push` vào `main`, PR và kích hoạt thủ công với 4 job: Backend Jest + Nest build, Frontend Vitest + Next build, Playwright regression camera/UI, và AI Service `unittest` (dùng `requirements-test.txt`, mock InsightFace).

```sh
# Backend unit test & build
cd backend && node node_modules/jest/bin/jest.js --runInBand && npm run build

# Backend E2E (cần PostgreSQL 18 + Redis 7 thật đã seed)
cd backend && npm run test:e2e

# Frontend unit test, build & Playwright visual/camera specs
cd frontend && npm test && npm run build
npx playwright test e2e/checkin-result.visual.spec.ts e2e/checkin-camera.visual.spec.ts

# AI service unit test (dùng venv Python 3.13 hoặc 3.10 riêng)
cd ai-service && python -m pip install -r requirements-test.txt && python -m unittest discover -s tests -v
```

**Mốc HEAD đã kiểm chứng:** `770` bài test tự động lõi (`555` Backend Jest đạt `83.48%` dòng, `72` E2E DB/Redis thật, `115` Frontend Vitest, `28` AI unittest — 3 test ảnh nội bộ skip khi thiếu `ai-service/data/`) + `26` test case Playwright visual/camera trên CI. Xem đầy đủ tại [`docs/vi/TEST_REPORT.md`](docs/vi/TEST_REPORT.md).

## Mục Lục Tài Liệu

| Chủ đề | Tiếng Việt | English |
| --- | --- | --- |
| Tổng quan & Khởi động nhanh | [`README.vi.md`](README.vi.md) | [`README.md`](README.md) |
| **Hướng dẫn Bàn giao (Đọc trước)** | [`docs/vi/HANDOVER.md`](docs/vi/HANDOVER.md) | [`docs/HANDOVER.md`](docs/HANDOVER.md) |
| **Hướng dẫn Triển khai & Vận hành** | [`docs/vi/DEPLOYMENT.md`](docs/vi/DEPLOYMENT.md) | [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) |
| **Lộ trình Phase 2** | [`docs/vi/ROADMAP.md`](docs/vi/ROADMAP.md) | [`docs/ROADMAP.md`](docs/ROADMAP.md) |
| Kiến trúc Hệ thống | [`docs/vi/architecture.md`](docs/vi/architecture.md) | [`docs/architecture/architecture.md`](docs/architecture/architecture.md) |
| Kế hoạch Bảo mật & Mô hình Đe dọa | [`docs/vi/security_plan.md`](docs/vi/security_plan.md) | [`docs/architecture/security_plan.md`](docs/architecture/security_plan.md) |
| Dữ liệu cục bộ & Ranh giới AI | [`docs/vi/local-data-and-ai-security.md`](docs/vi/local-data-and-ai-security.md) | [`docs/architecture/local-data-and-ai-security.md`](docs/architecture/local-data-and-ai-security.md) |
| Đặc tả API (REST + SSE + AI) | [`docs/vi/api_design.md`](docs/vi/api_design.md) | [`docs/api/api_design.md`](docs/api/api_design.md) |
| Báo cáo Kiểm thử, Benchmark & Pilot | [`docs/vi/TEST_REPORT.md`](docs/vi/TEST_REPORT.md) | [`docs/testing/TEST_REPORT.md`](docs/testing/TEST_REPORT.md) |
| Cổng chất lượng & Quy tắc nghiệp vụ | [`docs/vi/quality-gates.md`](docs/vi/quality-gates.md) | [`docs/testing/quality-gates.md`](docs/testing/quality-gates.md) |
| Mô phỏng Full-AI 600 sinh viên | [`docs/vi/LIVE_SIMULATION_REPORT.md`](docs/vi/LIVE_SIMULATION_REPORT.md) | [`docs/testing/LIVE_SIMULATION_REPORT.md`](docs/testing/LIVE_SIMULATION_REPORT.md) |
| Tài liệu Backend Service | [`docs/vi/services/backend.md`](docs/vi/services/backend.md) | [`backend/README.md`](backend/README.md) |
| Tài liệu Frontend Service | [`docs/vi/services/frontend.md`](docs/vi/services/frontend.md) | [`frontend/README.md`](frontend/README.md) |
| Tài liệu AI Service | [`docs/vi/services/ai-service.md`](docs/vi/services/ai-service.md) | [`ai-service/README.md`](ai-service/README.md) |
| Bảng thuật ngữ giao diện (VI ↔ EN) | [`docs/ui-copy-guidelines.md`](docs/ui-copy-guidelines.md) | [`docs/ui-copy-guidelines.md`](docs/ui-copy-guidelines.md) |
| Hướng dẫn cho coding agent | [`AGENTS.md`](AGENTS.md) | [`AGENTS.md`](AGENTS.md) |
| Hồ sơ lịch sử lưu trữ | [`docs/archive/README.md`](docs/archive/README.md) | [`docs/archive/README.md`](docs/archive/README.md) |

## Nhóm Thực Hiện (EIU Capstone v1.0)

- **Sinh viên:** Trần Minh Nghĩa, Đỗ Nguyễn Quang Hùng, Trịnh Nguyễn Huy Hoàng
- **Giảng viên hướng dẫn:** ThS. Hà Minh Ngọc — Khoa Công nghệ Thông tin và Truyền thông, Đại học Quốc tế Miền Đông (EIU)
