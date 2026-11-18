> Cập nhật 2026-11-18: Kiểm tra kính râm đã được gỡ khỏi hệ thống. Các mô tả/kết quả về kính râm bên dưới là dữ liệu lịch sử, không còn là yêu cầu hoặc hành vi hiện tại.

# Tài Liệu Chuẩn Kiểm Thử Hệ Thống & Kịch Bản Bắt Lỗi (Từ Phần 1 Đến Phần 6)

**Dự án:** Smart Attendance System (Monorepo: `backend/`, `frontend/`, `ai-service/`)  
**Ngày cập nhật:** 2026-10-24  
**Trạng thái kiểm thử:** **100% PASS (`64/64` Suites — `538/538` Automated Tests + `1,150` Concurrent Load Requests)**

---

## Mục Lục

1. [Tổng Quan Kết Quả Từ Phần 1 Đến Phần 6](#1-tổng-quan-kết-quả-từ-phần-1-đến-phần-6)
2. [Phần 1: Backend Unit Tests — Chi Tiết Các Mã Lỗi & Edge Cases Đã Test](#2-phần-1-backend-unit-tests--chi-tiết-các-mã-lỗi--edge-cases-đã-test)
3. [Phần 2: Backend E2E & Integration Tests — Các Lỗi Nghiệp Vụ, RBAC & Bảo Mật Đã Test](#3-phần-2-backend-e2e--integration-tests--các-lỗi-nghiệp-vụ-rbac--bảo-mật-đã-test)
4. [Phần 3: AI Service Automated Tests — Các Lỗi Nhận Diện Khuôn Mặt & Chống Giả Mạo Đã Test](#4-phần-3-ai-service-automated-tests--các-lỗi-nhận-diện-khuôn-mặt--chống-giả-mạo-đã-test)
5. [Phần 4: Frontend Unit & Hook Tests — Các Lỗi Giao Diện, Mạng & Camera Đã Test](#5-phần-4-frontend-unit--hook-tests--các-lỗi-giao-diện-mạng--camera-đã-test)
6. [Phần 5: Frontend E2E UI Tests (Playwright) — Kiểm Thử Hiển Thị & Trạng Thái Lỗi Trên Cả 3 Role](#6-phần-5-frontend-e2e-ui-tests-playwright--kiểm-thử-hiển-thị--trạng-thái-lỗi-trên-cả-3-role)
7. [Phần 6: Kiểm Thử Tải Lượng Lớn Người Dùng (High-Concurrency Load Test) & Chống DDoS](#7-phần-6-kiểm-thử-tải-lượng-lớn-người-dùng-high-concurrency-load-test--chống-ddos)
8. [Bảng Tổng Hợp Toàn Bộ Mã Lỗi Đã Kiểm Chứng (Full Error Code Matrix)](#8-bảng-tổng-hợp-toàn-bộ-mã-lỗi-đã-kiểm-chứng-full-error-code-matrix)
9. [Các Lỗi Thực Tế Trong Codebase Đã Phát Hiện & Khắc Phục Khi Viết Test](#9-các-lỗi-thực-tế-trong-codebase-đã-phát-hiện--khắc-phục-khi-viết-test)

---

## 1. Tổng Quan Kết Quả Từ Phần 1 Đến Phần 6

| Phần | Tầng kiểm thử | Công cụ / Framework | Số Suite | Số Test Case | Độ phủ / Chỉ số chính | Kết quả |
| :--- | :--- | :--- | :---: | :---: | :--- | :---: |
| **Phần 1** | Backend Unit Tests | `Jest` (`backend/src/**/*.spec.ts`) | `49 / 49` | `413 / 413` | `83.48%` Lines, `83.65%` Functions | **100% PASS** |
| **Phần 2** | Backend E2E & Integration | `Supertest` + PostgreSQL 18 + Redis 7 | `6 / 6` | `72 / 72` | Kiểm tra đầy đủ DB, PostGIS, pgvector, RBAC | **100% PASS** |
| **Phần 3** | AI Service Tests | `Pytest` + FastAPI TestClient + ONNX | `3 / 3` | `20 / 20` | Kiểm tra InsightFace, MiniFASNetV2, Mask, Occlusion | **100% PASS** |
| **Phần 4** | Frontend Unit & Hooks | `Vitest` + React Testing Library + JSDOM | `5 / 5` | `27 / 27` | 19 `ErrorCode` VI/EN, CameraGuard, Axios Refresh | **100% PASS** |
| **Phần 5** | Frontend E2E UI (3 Roles) | `Playwright` (`Chrome` Desktop & Mobile) | `1 / 1` | `6 / 6` | Kiểm tra 23 màn hình (`Admin`, `Lecturer`, `Student`) | **100% PASS** |
| **Phần 6** | High-Concurrency Load Test | `Node.js` Native Fetch + Redis/PostGIS | `4 kịch bản` | `1,150 reqs` | `50 → 150` concurrent users, `159–337 RPS`, `0% 5xx` | **100% PASS** |
| **TỔNG** | **Toàn bộ Monorepo** | **5 Frameworks** | **`64 / 64`** | **`538 / 538`** | **Đạt toàn bộ tiêu chí chất lượng & hiệu năng** | **100% PASS** |

---

## 2. Phần 1: Backend Unit Tests — Chi Tiết Các Mã Lỗi & Edge Cases Đã Test

**Lệnh chạy:** `cd backend && npm test` (`49/49` Suites, `413/413` Tests PASS)

### 2.1. Bộ Lọc Ngoại Lệ Toàn Cục (`src/common/filters/http-exception.filter.spec.ts`)
- **Ánh xạ mã lỗi chuẩn hóa từ HTTP Status:**
  - `400 Bad Request` $\rightarrow$ `VALIDATION_ERROR`
  - `401 Unauthorized` $\rightarrow$ `UNAUTHORIZED`
  - `403 Forbidden` $\rightarrow$ `FORBIDDEN`
  - `404 Not Found` $\rightarrow$ `NOT_FOUND`
  - `408 Request Timeout` $\rightarrow$ `TIMEOUT`
  - `409 Conflict` $\rightarrow$ `ALREADY_CHECKED_IN`
  - `413 Payload Too Large` $\rightarrow$ `PAYLOAD_TOO_LARGE`
  - `422 Unprocessable Entity` $\rightarrow$ `VALIDATION_ERROR`
  - `429 Too Many Requests` $\rightarrow$ `TOO_MANY_REQUESTS`
  - `>= 500` hoặc lỗi không phải `HttpException` $\rightarrow$ `SERVER_ERROR` (ẩn chi tiết nhạy cảm của hệ thống).
- **Edge cases đa ngôn ngữ (`nestjs-i18n`):**
  - Dịch tự động thông điệp lỗi theo header `Accept-Language: vi` và `Accept-Language: en`.
  - Xử lý trường hợp `exception.getResponse()` trả về chuỗi thuần (`string`), mảng lỗi (`string[]` từ `class-validator`), hoặc object tùy chỉnh có kèm `details` và `code` riêng (`FACE_NOT_MATCHED`, `LOCATION_REJECTED`).
  - Fallback an toàn khi `I18nContext.current()` trả về `undefined` hoặc khi bản dịch bị lỗi.

### 2.2. Kiểm Tra Dữ Liệu Đầu Vào (`src/common/pipes/validation.pipe.spec.ts`)
- Tự động loại bỏ các thuộc tính lạ không khai báo trong DTO (`whitelist: true`) để chống tấn công **Mass Assignment**.
- Tự động ép kiểu (`transform: true`) và ném lỗi `400 Bad Request` kèm danh sách lỗi chi tiết khi:
  - Thiếu trường bắt buộc (`@IsNotEmpty()`).
  - Sai định dạng UUID (`@IsUUID()`), email (`@IsEmail()`), hoặc vượt độ dài tối đa (`@MaxLength()`).

### 2.3. Xác Thực, Mật Khẩu & Phân Quyền (`src/auth/` & `src/users/`)
- **Lỗ hổng & lỗi đăng nhập (`auth.service.spec.ts`, `auth.controller.spec.ts`):**
  - Sai tên đăng nhập hoặc sai mật khẩu $\rightarrow$ `401 INVALID_CREDENTIALS` (không tiết lộ tài khoản nào tồn tại để chống User Enumeration).
  - Tài khoản bị vô hiệu hóa (`isActive: false`) $\rightarrow$ `403 ACCOUNT_LOCKED`.
  - Refresh Token không hợp lệ, đã hết hạn, bị thu hồi trong Redis, hoặc không khớp vân tay thiết bị (`rt_fingerprint`) $\rightarrow$ `401 UNAUTHORIZED` / `TOKEN_EXPIRED`.
  - Đăng nhập Google OAuth với token giả mạo hoặc email chưa được cấp phép trong hệ thống $\rightarrow$ `401 UNAUTHORIZED`.
- **Guards bảo vệ (`jwt-auth.guard.spec.ts`, `roles.guard.spec.ts`):**
  - Cho phép truy cập route gắn `@Public()`.
  - Chặn request thiếu cookie `access_token` hoặc chữ ký JWT bị sửa đổi (`401`).
  - Chặn `student` gọi endpoint của `lecturer`/`admin` và chặn `lecturer` gọi endpoint của `admin` (`403 FORBIDDEN`).

### 2.4. Sinh Trắc Học Khuôn Mặt & Mã Hóa (`src/biometrics/biometrics.service.spec.ts`)
- **Kiểm tra nghiêm ngặt file ảnh tải lên:**
  - Thiếu file upload $\rightarrow$ `400 Bad Request`.
  - File rỗng (`0 byte`) hoặc vượt quá giới hạn `5 MB` $\rightarrow$ `400 Bad Request`.
  - Sai MIME type (`application/pdf`, `text/plain`, `image/svg+xml`) $\rightarrow$ `400 INVALID_FILE_TYPE`.
  - **Chống giả mạo phần mở rộng (Magic Bytes Inspection):** Đổi tên file `.exe`/`.txt` thành `.jpg` nhưng byte đầu không khớp chữ ký `JPEG (FF D8 FF)`, `PNG (89 50 4E 47)`, hoặc `WebP (RIFF....WEBP)` $\rightarrow$ chặn ngay với `400 VALIDATION_ERROR` trước khi gửi sang AI Service.
- **Xử lý các mã lỗi trả về từ AI Service:**
  - Không tìm thấy khuôn mặt trong ảnh $\rightarrow$ `400 NO_FACE_DETECTED`.
  - Có nhiều hơn 1 khuôn mặt trong khung hình $\rightarrow$ `400 MULTIPLE_FACES_DETECTED`.
  - Phát hiện ảnh chụp lại màn hình / ảnh in giấy $\rightarrow$ `422 LIVENESS_FAILED`.
  - AI Service quá tải hoặc mất kết nối $\rightarrow$ `503 Service Unavailable`.
- **Cơ chế Rollback File Mã Hóa (`AES-256-GCM`):**
  - Nếu bước lưu vector sinh trắc học vào PostgreSQL thất bại sau khi đã ghi file ảnh mã hóa `.enc` ra ổ cứng, hệ thống tự động gọi `deleteBiometricImage()` để xóa file rác, đảm bảo không rò rỉ dữ liệu sinh trắc học.
- **Bảo vệ chống IDOR khi xem ảnh sinh trắc học (`getBiometricImage`):**
  - Sinh viên cố tình truyền `studentId` của sinh viên khác $\rightarrow$ `403 FORBIDDEN`.
  - Giảng viên xem ảnh của sinh viên không thuộc lớp mình dạy $\rightarrow$ `403 FORBIDDEN`.

### 2.5. Luồng Điểm Danh, Geofencing PostGIS, Mạng CIDR & pgvector (`src/attendance/`, `src/geofencing/`, `src/network/`, `src/face-recognition/`)
- **Các chốt chặn nghiệp vụ điểm danh (`attendance.service.spec.ts`, `attendance.processor.spec.ts`):**
  - Buổi học không tồn tại $\rightarrow$ `404 SESSION_NOT_FOUND`.
  - Sinh viên không có trong danh sách lớp học phần (`Enrollment`) $\rightarrow$ `403 FORBIDDEN`.
  - Điểm danh khi buổi học chưa bắt đầu (`SESSION_NOT_STARTED`), đã hết hạn (`CHECKIN_EXPIRED`), hoặc đã bị hủy/kết thúc (`SESSION_CANCELLED` / `SESSION_COMPLETED`) $\rightarrow$ từ chối điểm danh.
  - Điểm danh lần thứ 2 khi đã có trạng thái `present`/`late` $\rightarrow$ `409 ALREADY_CHECKED_IN`.
  - Ghi đè điểm danh thủ công (`overrideSingleAttendance` / `batchOverrideAttendance`) về trạng thái `pending` hoặc thiếu lý do (`reason`) $\rightarrow$ `400 Bad Request`.
- **Kiểm tra vị trí địa lý PostGIS (`geofencing.service.spec.ts`):**
  - Tọa độ GPS của sinh viên nằm ngoài bán kính `radius` của phòng học (`ST_DWithin` trả về `false`) $\rightarrow$ từ chối với lỗi `LOCATION_REJECTED` kèm khoảng cách lệch tính bằng mét.
  - Phòng học bị vô hiệu hóa (`isActive: false`) hoặc tọa độ vượt biên độ trái đất (`latitude` ngoài `[-90, 90]`, `longitude` ngoài `[-180, 180]`) $\rightarrow$ báo lỗi hợp lệ.
- **Kiểm tra dải mạng Wi-Fi trường (`network.service.spec.ts`, `cidr.utils.spec.ts`):**
  - Địa chỉ IP của sinh viên không thuộc bất kỳ dải CIDR (`IPv4`/`IPv6`) đang hoạt động nào của trường $\rightarrow$ chặn điểm danh.
  - Xử lý IP bọc trong IPv6-mapped IPv4 (`::ffff:192.168.1.10`) và chuỗi CIDR sai cú pháp (`999.999.999.999/24`, `/33`).
- **So khớp khuôn mặt pgvector & Biến đổi trực giao (`face-recognition.service.spec.ts`, `orthogonal-transform.service.spec.ts`, `vector.utils.spec.ts`):**
  - Sinh viên chưa đăng ký khuôn mặt (`FACE_NOT_REGISTERED`) $\rightarrow$ từ chối điểm danh.
  - Khoảng cách Cosine (`<=>`) vượt ngưỡng cho phép (độ tương đồng `< threshold`) $\rightarrow$ từ chối với `FACE_NOT_MATCHED`.
  - Vector không đủ `512 chiều`, chứa `NaN`/`Infinity`, hoặc vector không (`zero vector`) $\rightarrow$ chặn ngay với `BadRequestException`.

### 2.6. Khiếu Nại, Nhật Ký Kiểm Toán & Import Excel (`src/disputes/`, `src/audit-logs/`, `src/class-sections/`)
- **Khiếu nại điểm danh (`disputes.service.spec.ts`):**
  - Sinh viên khiếu nại bản ghi điểm danh của sinh viên khác $\rightarrow$ `403 FORBIDDEN`.
  - Gửi khiếu nại mới khi đang có khiếu nại `pending` trên cùng buổi học $\rightarrow$ `409 Conflict`.
  - Giảng viên duyệt/từ chối khiếu nại của lớp không do mình phụ trách $\rightarrow$ `403 FORBIDDEN`.
  - Duyệt lại khiếu nại đã ở trạng thái `approved`/`rejected` $\rightarrow$ `409 Conflict`.
- **Import danh sách sinh viên từ Excel (`excel-student-parser.service.spec.ts`):**
  - File Excel hỏng cấu trúc, không có worksheet, thiếu cột bắt buộc (`MSSV`, `Họ tên`, `Email`), dòng dữ liệu có email sai định dạng, hoặc trùng lặp MSSV trong cùng file $\rightarrow$ báo lỗi chi tiết từng dòng.
- **Nhật ký kiểm toán (`audit-logs.service.spec.ts`):**
  - Kiểm tra giới hạn phân trang biên (`page < 1`, `limit > 100`), lọc theo khoảng thời gian, hành động (`LOGIN_FAILED`, `ATTENDANCE_OVERRIDE`, `BIOMETRIC_REGISTER`), và ẩn các trường nhạy cảm (`passwordHash`, `refreshToken`).

---

## 3. Phần 2: Backend E2E & Integration Tests — Các Lỗi Nghiệp Vụ, RBAC & Bảo Mật Đã Test

**Lệnh chạy:** `cd backend && npm run test:e2e` (`6/6` Suites, `72/72` Tests PASS trên PostgreSQL 18 + Redis 7 thật)

| File E2E Spec | Các kịch bản lỗi, xung đột dữ liệu & bảo mật đã kiểm thử |
| :--- | :--- |
| **`test/route-audit.e2e-spec.ts`** & **`test/app.e2e-spec.ts`** | • Tự động quét các route bảo vệ: đảm bảo mọi request không có JWT cookie đều bị chặn với `401 UNAUTHORIZED`. |
| **`test/auth.e2e-spec.ts`** | • Đăng nhập sai mật khẩu (`401`), thiếu trường (`400`), dùng token giả mạo (`401`).<br/>• Xoay vòng Refresh Token (`POST /auth/refresh`): dùng lại Refresh Token cũ sau khi đã xoay vòng hoặc sau khi `POST /auth/logout` bị từ chối ngay lập tức (`401`).<br/>• Đổi mật khẩu với mật khẩu hiện tại sai (`401`) hoặc mật khẩu mới không đủ độ mạnh (`400`). |
| **`test/users.e2e-spec.ts`** | • Chặn `Student` và `Lecturer` truy cập API quản trị `/users` (`403 FORBIDDEN`).<br/>• Tạo user trùng `username` hoặc `email` (`409 Conflict`).<br/>• Khóa tài khoản (`PATCH /users/:id/status` với `isActive: false`) $\rightarrow$ xác nhận user đó không thể đăng nhập được nữa (`403 ACCOUNT_LOCKED`).<br/>• Giảng viên tạo tài khoản sinh viên kèm `sectionId` chuẩn `UUIDv7` của PostgreSQL 18 và chặn giảng viên ghi danh vào lớp của giảng viên khác (`403`). |
| **`test/academic-infra.e2e-spec.ts`** | • **Học kỳ (`Semesters`):** Tạo trùng tên học kỳ (`409`), `endDate <= startDate` (`400`), xóa học kỳ đang chứa lớp học phần (`409 Restrict`).<br/>• **Môn học (`Subjects`):** Tạo trùng mã môn học (`409`), số tín chỉ `<= 0` (`400`), xóa môn học đang có lớp học phần (`409 Restrict`).<br/>• **Phòng học (`Rooms` PostGIS):** Tạo trùng mã phòng (`409`), tọa độ `latitude > 90` hoặc `longitude > 180` (`400`), bán kính `radius <= 0` (`400`).<br/>• **Mạng Wi-Fi (`Network` CIDR):** Chuỗi IP/CIDR sai định dạng (`400`), trùng dải mạng (`409`).<br/>• **Lịch học (`SectionSchedules`):** Phát hiện xung đột trùng phòng học hoặc trùng giờ dạy của giảng viên trong cùng thứ (`409 Conflict`); chặn sinh buổi học lần 2 trên cùng lịch học (`409 Conflict`). |
| **`test/attendance-disputes-dashboard.e2e-spec.ts`** | • **RBAC 3 Role trên Dashboard & Timetable:** Chặn `Student`/`Lecturer` gọi `/dashboard/admin/*` (`403`), chặn `Student` gọi `/lecturer/timetable/*` (`403`), chặn `Lecturer` gọi `/dashboard/student/stats` (`403`).<br/>• **Bảo mật Sinh trắc học (`/biometrics`):** Chặn upload rỗng (`403`/`400`), chặn `Student A` xem ảnh sinh trắc học của `Student B` (`403 IDOR`), chặn upload file giả mạo Magic Bytes (`400 VALIDATION_ERROR`).<br/>• **Điểm danh & Điều khiển phiên học (`/attendance`):** Chặn `Student` xem danh sách điểm danh cả lớp (`403`), chặn `POST /attendance/check-in` thiếu tọa độ/session (`400 VALIDATION_ERROR`), trả `404` khi tra cứu `jobId` không tồn tại, chặn `Lecturer` mở luồng SSE dành riêng cho `Student` (`403`).<br/>• **Luồng Khiếu nại (`/disputes`):** Chặn `Student` gửi khiếu nại trùng (`409 Conflict`), chặn `Student` tự duyệt khiếu nại của mình (`403 FORBIDDEN`), xác nhận khi `Lecturer` duyệt (`approved`) thì trạng thái điểm danh tự động chuyển từ `absent` sang `present`.<br/>• **Nhật ký hệ thống (`/audit-logs`):** Chặn `Student` và `Lecturer` xem nhật ký hệ thống (`403 FORBIDDEN`). |

---

## 4. Phần 3: AI Service Automated Tests — Các Lỗi Nhận Diện Khuôn Mặt & Chống Giả Mạo Đã Test

**Lệnh chạy:** `cd ai-service && python -m pytest tests/ -v` (`3/3` Suites, `20/20` Tests PASS)

### 4.1. Các Mã Lỗi Trên Endpoint Trọng Yếu `POST /api/faces/verify` (`tests/test_ai_service.py`)
1. **`400 NO_FACE_DETECTED`**: Ảnh phong cảnh, ảnh che kín mặt, hoặc ảnh trống không phát hiện được khuôn mặt nào.
2. **`400 MULTIPLE_FACES_DETECTED`**: Ảnh có $\ge 2$ người trong khung hình (chống gian lận điểm danh kèm người khác).
3. **`400 SUNGLASSES_DETECTED`**: Khuôn mặt đeo kính râm tối màu hoặc che khuất vùng mắt (`dark_pixel_ratio >= 0.25` và `luminance_ratio < 0.92` từ `occlusion_engine.py`).
4. **`400 MASK_DETECTED` (Ưu tiên thông báo trước lỗi Spoof)**: Khi người dùng đeo khẩu trang (`mask_score >= 0.70` từ model `MobileNetV2`) khiến bước chống giả mạo (`MiniFASNetV2`) đánh trượt, hệ thống trả về `400 MASK_DETECTED` (thay vì `403 SPOOF_DETECTED`) để hướng dẫn sinh viên tháo khẩu trang chính xác.
5. **`403 SPOOF_DETECTED`**: Phát hiện khuôn mặt giả mạo qua màn hình điện thoại/máy tính hoặc ảnh in (`is_real = False`, `real_score < 0.60` từ model `MiniFASNetV2.onnx`).
6. **`422 Unprocessable Entity`**: Request multipart thiếu trường `file`.

### 4.2. Các Lỗi Trên Các Route Quản Lý Khuôn Mặt & Engine Nội Bộ (`tests/test_mask_engine.py`, `tests/test_occlusion_engine.py`)
- `POST /api/faces/register`: Chặn đăng ký khi ảnh có 0 mặt (`400`), nhiều mặt (`400`), hoặc ảnh giả mạo (`403`).
- `POST /api/faces/recognize`: Chặn nhận diện khi bất kỳ khuôn mặt nào trong ảnh bị phát hiện là giả mạo (`403`).
- `DELETE /api/faces/{person_id}`: Trả về `404 Not Found` khi xóa `person_id` không tồn tại.
- **Edge cases xử lý ảnh & ONNX Runtime:**
  - Byte ảnh bị hỏng/không phải định dạng ảnh $\rightarrow$ ném `ValueError("Cannot decode image")`.
  - Ảnh PNG có kênh trong suốt `RGBA` $\rightarrow$ tự động chuyển đổi sang `RGB`/`BGR` 3 kênh không gây lỗi kích thước tensor.
  - Tọa độ bounding box bị âm hoặc vượt quá kích thước khung hình (`[-100, -50, 800, 900]`) $\rightarrow$ tự động cắt biên an toàn (`clamping`) về tensor `(1, 224, 224, 3)` cho Mask Detector và `(1, 3, 80, 80)` cho Anti-Spoof.
  - Đường dẫn model `.onnx` không tồn tại $\rightarrow$ `mask_engine.init()` báo lỗi `RuntimeError` ngay lập tức (Fail-Fast).

---

## 5. Phần 4: Frontend Unit & Hook Tests — Các Lỗi Giao Diện, Mạng & Camera Đã Test

**Lệnh chạy:** `cd frontend && npm test` (`5/5` Suites, `27/27` Tests PASS)

1. **Kiểm tra toàn bộ 19 Mã lỗi Song ngữ `VI`/`EN` (`src/lib/__tests__/errors.test.ts`):**
   - Xác nhận đủ 19 mã lỗi trong `ErrorCode` đều có thông báo tiếng Việt (`ERROR_MESSAGES_VI`) và tiếng Anh (`ERROR_MESSAGES_EN`) rõ ràng, không trùng lặp, tự động đổi theo cookie `NEXT_LOCALE`.
   - Kiểm tra `parseApiError()` bóc tách chuẩn cấu trúc `{ error: { code, message, details } }` từ Backend và ánh xạ chính xác toàn bộ mã HTTP (`400`, `401`, `403`, `404`, `408`, `409`, `422`, `429`, `500`, `502`, `503`, `418`).
2. **Kiểm tra Schema Validate Đầu Vào (`src/lib/__tests__/validators.test.ts`):**
   - `loginSchema`: Chặn username rỗng, `< 3` ký tự, `> 50` ký tự và mật khẩu `< 6` ký tự.
   - `imageUploadSchema`: Chặn chuỗi rỗng, chuỗi URL độc hại không phải Base64, và chặn ảnh Base64 có dung lượng ước tính `> 5MB`.
   - `coordinatesSchema` & `checkinSchema`: Chặn vĩ độ ngoài `[-90, 90]`, kinh độ ngoài `[-180, 180]`, thiếu `session_id`.
3. **Kiểm tra Xử lý Lỗi Mạng & Hàng Đợi Refresh Token (`src/lib/__tests__/api-client.test.ts`):**
   - Lỗi hết thời gian chờ (`ECONNABORTED`) $\rightarrow$ chuẩn hóa thành `ApiError(408, ErrorCode.TIMEOUT)`.
   - Mất kết nối mạng $\rightarrow$ tự động thử lại theo cấu hình `retries` + `retryDelay`, nếu vẫn lỗi trả về `ApiError(0, ErrorCode.NETWORK_ERROR)`.
   - Nhận mã `403` $\rightarrow$ tự động chuyển hướng sang `/unauthorized` (trừ khi bật cờ `skipAuthRedirect`).
   - Nhận mã `401` $\rightarrow$ tự động gọi `/api/auth/refresh` ngầm và thực thi lại request gốc; nếu refresh thất bại (hết hạn phiên) thì giải phóng hàng đợi và chuyển hướng về `/login`.
4. **Kiểm tra Chặn Camera Ảo & Lỗi Camera (`src/app/(mobile)/student/_utils/__tests__/camera-guards.test.ts`):**
   - `VirtualCameraGuard`: Phát hiện và chặn toàn bộ thiết bị camera ảo phổ biến (`OBS Virtual Camera`, `ManyCam`, `Snap Camera`, `DroidCam`, `Iriun Webcam`, `XSplit VCam`, `Simulated Video Input`) qua cả nhãn luồng video (`checkStreamLabel`) và danh sách thiết bị (`enumerateDevices`).
   - `parseCameraError`: Kiểm tra thông báo lỗi song ngữ `VI`/`EN` cho 11 mã lỗi phần cứng/trình duyệt (`NotAllowedError`, `PermissionDeniedError`, `NotFoundError`, `DevicesNotFoundError`, `NotReadableError`, `TrackStartError`, `OverconstrainedError`, `ConstraintNotSatisfiedError`, `SecurityError`, `AbortError`, và lỗi lạ).
5. **Kiểm tra Cắt Ảnh `1:1` & Luồng SSE (`src/lib/__tests__/image-crop-and-realtime.test.ts`):**
   - `cropFaceToSquare`: Trả về `null` an toàn khi video chưa sẵn sàng (`videoWidth = 0`), tự động quy đổi tọa độ chuẩn hóa `[0..1]`, chống tràn viền khi khuôn mặt ở sát góc khung hình, và xuất ảnh vuông `400x400` JPEG.

---

## 6. Phần 5: Frontend E2E UI Tests (Playwright) — Kiểm Thử Hiển Thị & Trạng Thái Lỗi Trên Cả 3 Role

**Lệnh chạy:** `cd frontend && npm run test:e2e` (`6/6` Kịch bản E2E — **23/23 Màn Hình PASS**)

1. **Kiểm thử Chặn Truy Cập Trái Phép (Middleware Auth Guard):**
   - Truy cập `/admin/dashboard`, `/lecturer/dashboard`, `/student/dashboard` khi chưa có cookie xác thực đều bị chuyển hướng tức thì về `/login?redirect=...`.
2. **Kiểm thử Trang Đăng Nhập (`/login`) & Trang Cấm Truy Cập (`/unauthorized`):**
   - Bấm nút đăng nhập khi để trống ô nhập $\rightarrow$ hiển thị thông báo lỗi chữ đỏ ngay dưới từng ô input.
   - Chuyển đổi ngôn ngữ `VI` $\leftrightarrow$ `EN` trực tiếp trên giao diện.
   - Khi API trả về `401 INVALID_CREDENTIALS` hoặc `403 ACCOUNT_LOCKED` $\rightarrow$ giao diện hiển thị đúng thông báo lỗi tương ứng.
   - Trang `/unauthorized` hiển thị rõ mã lỗi `403 — Forbidden` và nút quay về `/login`.
3. **Kiểm thử Hiển Thị Đầy Đủ 3 Role Không Lỗi Runtime (`0 Client Exceptions`):**
   - **Role 1 — Admin Desktop (`1280×800`):** Kiểm tra 9 màn hình (`/admin/dashboard`, `/admin/users`, `/admin/subjects`, `/admin/rooms`, `/admin/network`, `/admin/classes`, `/admin/setup-class`, `/admin/logs`, `/admin/settings`).
   - **Role 2 — Lecturer Desktop (`1280×800`):** Kiểm tra 6 màn hình (`/lecturer/dashboard`, `/lecturer/classes`, `/lecturer/timetable`, `/lecturer/students`, `/lecturer/disputes`, `/lecturer/settings`).
   - **Role 3 — Student Mobile (`390×844` iPhone 14 Pro):** Kiểm tra 6 màn hình (`/student/dashboard`, `/student/face-register`, `/student/checkin/[session_id]`, `/student/history`, `/student/disputes`, `/student/settings`).

---

## 7. Phần 6: Kiểm Thử Tải Lượng Lớn Người Dùng (High-Concurrency Load Test) & Chống DDoS

**Lệnh chạy:** `node tests/load/load-test.mjs` (**1,150 Concurrent Requests — 0% Lỗi 5xx**)

| Kịch bản bắn tải | Số Request | Concurrency | Thông lượng (RPS) | p50 (ms) | p95 (ms) | p99 (ms) | Tỷ lệ lỗi 5xx | Kết quả HTTP Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **1. Cao điểm đầu giờ (Dashboard & Lịch học 3 Role)** | `200` | `50 users` | **`159.2 req/s`** | `231.72` | `545.83` | `655.22` | **`0.00%`** | `200 OK: 200` |
| **2. Lịch sử Điểm danh, Thời khóa biểu & Phòng học** | `300` | `100 users` | **`181.9 req/s`** | `475.45` | `1044.78` | `1349.86` | **`0.00%`** | `200 OK: 300` |
| **3. Đỉnh tải Tổng hợp (Backend + PostGIS + AI Health)** | `500` | `150 users` | **`239.3 req/s`** | `416.84` | `1734.79` | `1790.77` | **`0.00%`** | `200 OK: 500` |
| **4. Kiểm tra Chống DDoS / Rate-Limiter từ 1 IP duy nhất** | `150` | `150 reqs` | **`337.2 req/s`** | `398.73` | `411.34` | `412.96` | **`0.00%`** | `200 OK: 100`, `429: 50` |

- **Đánh giá khả năng chịu tải:** Hệ thống xử lý mượt **1,000 requests** từ **50 → 150 người dùng đồng thời** với tốc độ **159 – 239 req/s** mà không xảy ra bất kỳ lỗi sập kết nối hay lỗi máy chủ `5xx` nào (`0.00%`).
- **Đánh giá khả năng chống DDoS / Brute-force:** Khi 1 địa chỉ IP duy nhất gửi dồn dập `150 requests` cùng lúc, `ThrottlerGuard` chặn chính xác `50 requests` vượt ngưỡng với mã lỗi `429 TOO_MANY_REQUESTS`.

---

## 8. Bảng Tổng Hợp Toàn Bộ Mã Lỗi Đã Kiểm Chứng (Full Error Code Matrix)

| STT | Mã lỗi (`ErrorCode`) | HTTP Status | Nơi phát sinh / Kiểm thử | Song ngữ `VI` / `EN` | Kết quả |
| :---: | :--- | :---: | :--- | :---: | :---: |
| 1 | `INVALID_CREDENTIALS` | `401` | Backend `AuthService` + Frontend `/login` E2E | ✅ Có | **PASS** |
| 2 | `TOKEN_EXPIRED` | `401` | Backend `JwtAuthGuard` + Frontend `apiClient` | ✅ Có | **PASS** |
| 3 | `ACCOUNT_LOCKED` | `403` | Backend `AuthService` + Users E2E + `/login` E2E | ✅ Có | **PASS** |
| 4 | `UNAUTHORIZED` | `401` | Backend `HttpExceptionFilter` + Route Audit E2E | ✅ Có | **PASS** |
| 5 | `FORBIDDEN` | `403` | Backend `RolesGuard` + IDOR E2E + `/unauthorized` | ✅ Có | **PASS** |
| 6 | `SESSION_EXPIRED` | `400`/`422` | Backend `AttendanceService` + Frontend `errors.ts` | ✅ Có | **PASS** |
| 7 | `SESSION_NOT_FOUND` | `404` | Backend `AttendanceService` + Frontend `errors.ts` | ✅ Có | **PASS** |
| 8 | `FACE_NOT_MATCHED` | `422` | Backend `AttendanceProcessor` (pgvector `<=>`) | ✅ Có | **PASS** |
| 9 | `FACE_NOT_REGISTERED` | `400`/`422` | Backend `BiometricsService` / `FaceRecognitionService` | ✅ Có | **PASS** |
| 10 | `LOCATION_REJECTED` | `422` | Backend `GeofencingService` (PostGIS `ST_DWithin`) | ✅ Có | **PASS** |
| 11 | `ALREADY_CHECKED_IN` | `409` | Backend `AttendanceService` + `HttpExceptionFilter` | ✅ Có | **PASS** |
| 12 | `NO_FACE_DETECTED` | `400` | AI Service `/api/faces/verify` + `BiometricsService` | ✅ Có | **PASS** |
| 13 | `MULTIPLE_FACES_DETECTED` | `400` | AI Service `/api/faces/verify` + `BiometricsService` | ✅ Có | **PASS** |
| 14 | `SUNGLASSES_DETECTED` | `400` | AI Service `occlusion_engine` + `AiClientService` | ✅ Có | **PASS** |
| 15 | `MASK_DETECTED` | `400` | AI Service `mask_engine` + `AiClientService` | ✅ Có | **PASS** |
| 16 | `SPOOF_DETECTED` / `LIVENESS_FAILED` | `403`/`422` | AI Service `antispoof_engine` + `BiometricsService` | ✅ Có | **PASS** |
| 17 | `FILE_TOO_LARGE` / `PAYLOAD_TOO_LARGE` | `413`/`400` | Backend `BiometricsService` + Frontend `validators.ts` | ✅ Có | **PASS** |
| 18 | `INVALID_FILE_TYPE` | `400` | Backend Magic Bytes Inspection + Frontend `errors.ts` | ✅ Có | **PASS** |
| 19 | `VALIDATION_ERROR` | `400`/`422` | Backend `CustomValidationPipe` + `HttpExceptionFilter` | ✅ Có | **PASS** |
| 20 | `NETWORK_ERROR` | `0` | Frontend `api-client.ts` (Offline / Retry) | ✅ Có | **PASS** |
| 21 | `TIMEOUT` | `408` | Backend `HttpExceptionFilter` + Frontend `ECONNABORTED` | ✅ Có | **PASS** |
| 22 | `TOO_MANY_REQUESTS` | `429` | Backend `ThrottlerGuard` + Load Test Scenario 4 | ✅ Có | **PASS** |
| 23 | `NOT_FOUND` | `404` | Backend `HttpExceptionFilter` + AI Service + Frontend | ✅ Có | **PASS** |
| 24 | `SERVER_ERROR` | `500+` | Backend `HttpExceptionFilter` + Frontend `errors.ts` | ✅ Có | **PASS** |
| 25 | `UNKNOWN` | `4xx` | Frontend `parseApiError` fallback | ✅ Có | **PASS** |

---

## 9. Các Lỗi Thực Tế Trong Codebase Đã Phát Hiện & Khắc Phục Khi Viết Test

Trong quá trình viết và chạy bộ test từ Phần 1 đến Phần 6, **3 lỗi logic thực tế trong mã nguồn sản phẩm (Production Bugs)** đã được phát hiện và sửa triệt để:

1. **Lỗi 1 — `HttpExceptionFilter` trả nhầm mã `SERVER_ERROR` cho ngoại lệ chuỗi (`string`):**
   - **File:** `backend/src/common/filters/http-exception.filter.ts`
   - **Hiện tượng:** Khi một service ném `new HttpException('Thông báo lỗi', 422)` (truyền chuỗi thay vì object), nhánh `typeof exceptionResponse === 'string'` không gọi `this.mapStatusToErrorCode(status)`, khiến `code` giữ nguyên giá trị mặc định `'SERVER_ERROR'` dù HTTP status là `422` hay `404`.
   - **Cách sửa:** Đã bổ sung `code = this.mapStatusToErrorCode(status);` vào nhánh xử lý chuỗi.

2. **Lỗi 2 — `CreateStudentAccountDto` từ chối khóa chính `UUIDv7` của PostgreSQL 18 (`400 Bad Request`):**
   - **File:** `backend/src/users/dto/create-student-account.dto.ts`
   - **Hiện tượng:** Toàn bộ khóa chính trong PostgreSQL 18 dùng hàm `uuidv7()`, nhưng thuộc tính `sectionId` trong `CreateStudentAccountDto` lại gắn decorator `@IsUUID(4)`, dẫn đến việc Giảng viên tạo sinh viên mới kèm `sectionId` thật luôn bị từ chối với lỗi `400 VALIDATION_ERROR`.
   - **Cách sửa:** Đã đổi `@IsUUID(4)` thành `@IsUUID()` để chấp nhận chuẩn UUIDv7.

3. **Lỗi 3 — `UsersController` gắn cứng giới hạn `@Throttle` không đọc biến môi trường:**
   - **File:** `backend/src/users/controllers/users.controller.ts`
   - **Hiện tượng:** Endpoint `POST /users` gắn cứng `@Throttle({ default: { limit: 10, ttl: 60_000 } })` khiến cấu hình `THROTTLE_LIMIT` trong môi trường kiểm thử/vận hành không có tác dụng.
   - **Cách sửa:** Đã cập nhật đọc động từ `process.env.THROTTLE_LIMIT`.

---

## 10. Kịch Bản Mô Phỏng Thực Tế Quy Mô Lớn (600 Tài Khoản / 4 Lớp Học Phần)

- **File kịch bản mô phỏng:** `tests/load/school-simulation.mjs`
- **File chụp kiểm chứng UI:** `frontend/e2e/capture-simulation-ui.spec.ts`
- **Quy mô:** **600 tài khoản sinh viên (`sim_stu_0001` .. `sim_stu_0600`)** phân bổ đều vào **4 lớp học phần (`CS_SIM_2026_01` .. `CS_SIM_2026_04`, 150 SV/lớp)** do giảng viên `lec_nguyen` (`Nguyễn Văn An`) phụ trách tại phòng `B4-201`.
- **Kiểm duyệt đăng ký khuôn mặt (`POST /biometrics/register`):**
  - Ảnh đeo khẩu trang (`mask_0.jpg` .. `mask_6.jpg`): **Từ chối 100% (`400 Bad Request - MASK_DETECTED`, `maskScore = 0.9996 - 1.0000`)**.
  - Ảnh đeo mắt kính đen (`sunglasses_001.jpg`): **Từ chối 100% (`400 Bad Request - SUNGLASSES_DETECTED`, `sunglassesScore = 1.0000`)**.
  - Ảnh khuôn mặt chuẩn không che mặt (`face_000.jpg` .. `face_009.jpg` từ dataset công khai): **Duyệt 100% (`200 OK`, `livenessScore >= 0.9817`)**.
- **Kết quả điểm danh trên 600 sinh viên (hoàn tất trong `68.7s`):**
  - `present` (Có mặt đúng giờ): **284 SV** (`71 SV/lớp`)
  - `late` (Đi trễ `+20 phút`): **120 SV** (`30 SV/lớp`)
  - `absent` (Vắng mặt): **80 SV** (`20 SV/lớp`)
  - `excused` (Nghỉ có phép): **16 SV** (`4 SV/lớp`)
  - `pending` — Bị từ chối (`100 SV`, `25 SV/lớp`):
    - Đeo khẩu trang (`MASK_DETECTED`): **16 SV**
    - Đeo mắt kính đen (`SUNGLASSES_DETECTED`): **20 SV**
    - Sai khuôn mặt / Điểm danh hộ (`LOW_SIMILARITY`): **20 SV**
    - Ngoài bán kính GPS phòng học (`OUT_OF_RANGE`): **24 SV**
    - Sai dải mạng Wi-Fi / IP trường (`IP_NOT_ALLOWED`): **20 SV**

