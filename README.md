# Smart Attendance System

[![CI](https://github.com/MinhNghiaZ/Smart-Attendance-System/actions/workflows/ci.yml/badge.svg)](https://github.com/MinhNghiaZ/Smart-Attendance-System/actions/workflows/ci.yml)

Đồ án hệ thống điểm danh thông minh tại EIU, phục vụ sinh viên, giảng viên và quản trị viên. Luồng điểm danh kết hợp xác minh khuôn mặt, kiểm tra mạng và vị trí GPS; backend quyết định kết quả và trả cập nhật theo thời gian thực.

## Chức năng và trạng thái

- **Sinh viên:** đăng ký khuôn mặt, điểm danh bằng camera, xem kết quả từng bước và lịch sử điểm danh.
- **Giảng viên:** quản lý phiên điểm danh, theo dõi kết quả trực tiếp và xuất Excel.
- **Quản trị viên:** quản lý dữ liệu đào tạo, tài khoản và cấu hình liên quan.
- **Xác minh AI:** trích xuất embedding khuôn mặt, chống giả mạo và kiểm tra che khuất khuôn mặt.
- **Trải nghiệm điểm danh:** phân biệt trạng thái 3/3, 2/3, 1/3; lỗi chụp ảnh/gửi yêu cầu hiển thị ngay trên giao diện, có thao tác thử lại.
- **Ngôn ngữ:** tiếng Việt và tiếng Anh.

Dự án đang phát triển. Một số màn hình còn dùng dữ liệu mẫu; không nên xem toàn bộ giao diện là chức năng đã tích hợp hoàn chỉnh. Số bước xác minh đạt không tự quyết định có mặt/vắng: giao diện dùng kết quả do server trả về. Thiếu GPS không làm frontend tự chặn yêu cầu; backend tiếp tục đánh giá theo quy tắc phiên điểm danh.

## Kiến trúc

| Thành phần | Công nghệ | Cổng mặc định |
|---|---|---|
| `frontend/` | Next.js 16, React 19, Tailwind CSS v4, next-intl | 3000 |
| `backend/` | NestJS 11, Prisma 7, BullMQ | 3001 |
| `ai-service/` | FastAPI, InsightFace, MiniFASNetV2/ONNX | 8000, nội bộ Docker |
| Database | PostgreSQL 18, PostGIS, pgvector | 5432 |
| Queue và pub/sub | Redis 7 | 6379 |

Frontend gửi ảnh và dữ liệu vị trí tới backend. Backend kiểm tra quyền, điều phối tác vụ qua BullMQ và gọi AI service để suy luận. Kết quả được phát qua Redis pub/sub và SSE; sinh viên có polling dự phòng khi cần.

JWT được lưu bằng cookie HttpOnly. Student ID được lấy từ phiên đăng nhập; các ngưỡng xác minh được kiểm tra phía server. AI service dùng khóa nội bộ và không được public ra host trong Compose mặc định. Xem [thiết kế bảo mật và dữ liệu AI](docs/architecture/local-data-and-ai-security.md).

## Chạy bằng Docker

Cần Docker Engine/Docker Desktop có Compose. Lần đầu cần Internet để cài dependency và tải model InsightFace. Hai model ONNX nhỏ được lưu trong `ai-service/models/`.

1. Tạo `backend/.env` từ [backend/.env.example](backend/.env.example) và `ai-service/.env` từ [ai-service/.env.example](ai-service/.env.example). Không ghi đè file môi trường đang dùng.
2. Điền các giá trị bắt buộc:
   - `JWT_SECRET` và `JWT_REFRESH_SECRET`: khác nhau, mỗi giá trị ít nhất 32 ký tự.
   - `BIOMETRIC_ENCRYPTION_KEY`: 64 ký tự hexadecimal; `EMBEDDING_TRANSFORM_SECRET`: ít nhất 32 ký tự.
   - `REDIS_PASSWORD`: đặt rõ giá trị cho Redis và backend.
   - `ALLOWED_ORIGIN`: địa chỉ frontend, mặc định local là `http://localhost:3000`.
   - Cấu hình SMTP nếu sử dụng các luồng gửi email.
3. Đặt cùng một `AI_SERVICE_API_KEY` ngẫu nhiên, ít nhất 32 ký tự, trong hai file môi trường. Có thể đồng bộ bằng script sau nếu máy có Python:

   ```sh
   python scripts/setup_ai_service_key.py
   ```

4. Tại thư mục gốc, chạy:

   ```sh
   docker compose up --build -d
   docker compose logs -f backend ai-service
   ```

Mở **http://localhost:3000**. Backend tự chạy migration và seed khi DB trống. Compose tự đổi host DB/Redis/AI sang tên service nội bộ. Có thể đặt `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` trong file `.env` ở thư mục gốc để thay giá trị DB mặc định.

Khi triển khai ngoài máy cá nhân, đổi thông tin mặc định, cấu hình origin đúng địa chỉ truy cập và dùng HTTPS để camera/GPS hoạt động. Cấu hình Compose hiện vẫn publish cổng DB/Redis; cần giới hạn truy cập mạng phù hợp trước khi triển khai.

## Phát triển trên máy

Dùng Node.js 22.12+ trong dòng 22. Chạy lệnh npm trong từng service; `package.json` ở thư mục gốc không có script chạy ứng dụng.

Sau khi cấu hình các file môi trường như trên, khởi động hạ tầng và AI:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service
```

Bản override chỉ mở AI tại `127.0.0.1:8000`. Trong `backend/.env`, đặt `DATABASE_URL` trỏ tới DB local với đúng thông tin đăng nhập, `REDIS_HOST=localhost`, `AI_SERVICE_URL=http://localhost:8000`.

**Backend** — terminal riêng:

```sh
cd backend
npm ci
npx prisma generate
npx prisma migrate dev
npx prisma db seed
npm run start:dev
```

**Frontend** — terminal riêng:

```sh
cd frontend
npm ci
npm run dev
```

Frontend mặc định gọi `/api`, được Next.js proxy tới `http://localhost:3001`. Có thể đặt `BACKEND_URL` trong `frontend/.env.local` nếu backend chạy ở địa chỉ khác. Google OAuth là cấu hình riêng; xem [frontend/.env.example](frontend/.env.example).

Nếu chạy AI trực tiếp thay vì Docker, dùng môi trường Python riêng và `ai-service/requirements.txt`; Docker production hiện dùng Python 3.10. InsightFace cần công cụ biên dịch C++. Bộ dependency test bên dưới không thay thế runtime AI đầy đủ.

## Kiểm thử và CI

[Workflow CI](.github/workflows/ci.yml) chạy khi push lên `main`, khi mở/cập nhật pull request hoặc kích hoạt thủ công:

| Job | Kiểm tra |
|---|---|
| Backend | Jest unit tests và Nest build |
| Frontend | Vitest và Next production build |
| Check-in browser | Playwright cho camera/CheckinResult, lưu ảnh và report trong artifact 7 ngày |
| AI | Unittest với dependency test riêng và model ONNX trong repo |

Lệnh chạy tại từng thư mục:

```sh
# backend/
node node_modules/jest/bin/jest.js --runInBand
npm run build

# frontend/
npm test
npm run build
npx playwright install chrome
npx playwright test e2e/checkin-result.visual.spec.ts e2e/checkin-camera.visual.spec.ts

# ai-service/ — môi trường Python 3.13 riêng cho test
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

Kết quả kiểm tra local ngày **17/11/2026**: backend **524/524**, frontend **101/101**, AI **33/33**, Playwright **25/25**; build frontend/backend thành công. Đây là kết quả tại máy phát triển, không thay thế trạng thái workflow GitHub ở badge đầu trang.

CI chưa bao gồm E2E với Postgres/Redis thật, lint toàn repo, kiểm thử tải hoặc đánh giá độ chính xác AI trên tập dữ liệu thực tế. InsightFace được mock trong unit test; ba test ảnh cá nhân có thể skip khi checkout sạch. Không commit ảnh sinh trắc hoặc ảnh kiểm thử sinh ra. Quy tắc chi tiết và giới hạn kiểm chứng nằm trong [quality gates](docs/testing/quality-gates.md).

## Tài liệu

- [Kiến trúc hệ thống](docs/architecture/architecture.md)
- [Thiết kế API](docs/api/api_design.md)
- [Quy tắc nghiệp vụ và kiểm thử](docs/testing/quality-gates.md)
- [Bảo mật, lưu trữ và ranh giới AI service](docs/architecture/local-data-and-ai-security.md)
- [Kế hoạch bảo mật](docs/architecture/security_plan.md)
- [Kế hoạch triển khai](docs/master_plan.md) — tài liệu kế hoạch; đối chiếu code và quality gates để biết trạng thái hiện tại.
- [Quy ước đóng góp cho coding agent](AGENTS.md)
