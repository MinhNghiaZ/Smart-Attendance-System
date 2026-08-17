# Walkthrough: Cơ Chế Lưu & Lấy Ảnh Điểm Danh Theo Môn Học / Ngày Tháng

Đã hoàn thành triển khai cơ chế lưu ảnh cho mỗi lần điểm danh (1 lần điểm danh = 1 ảnh), phân cấp theo thư mục môn học / ngày tháng, mã hóa chuẩn AES-256-GCM, lưu telemetry vào PostgreSQL `attendance_details` và cung cấp API stream ảnh giải mã.

---

## 1. Cấu Trúc Thư Mục Lưu Trữ
Ảnh chụp mỗi lượt điểm danh được mã hóa AES-256-GCM và lưu trữ theo cấu trúc:
```text
storage/
└── attendance/
    └── {subject_code}/
        └── {YYYY-MM-DD}/
            └── {studentCode}_{attendanceId}_{timestamp}.enc
```
- **Subject Code**: Tên mã môn học được chuẩn hóa ký tự an toàn (`CS101`, `MATH201`, v.v.).
- **Date**: Lấy theo `sessionDate` của buổi học (`2026-08-17`).
- **Tên file**: Kết hợp mã sinh viên (MSSV / Username), UUID của lượt điểm danh và timestamp.
- **Bảo mật**: File lưu dưới định dạng `.enc` gồm `[12-byte IV][16-byte Auth Tag][Ciphertext]` được bảo vệ bằng khóa `BIOMETRIC_ENCRYPTION_KEY`.

---

## 2. Các Thành Phần Đã Triển Khai

### 1. Cấu hình & Môi trường
- [configuration.ts](file:///D:/Smart-Attendance-System/backend/src/config/configuration.ts): Thêm cấu hình `attendance.storagePath` (mặc định: `storage/attendance`).
- [env.validation.ts](file:///D:/Smart-Attendance-System/backend/src/config/env.validation.ts): Thêm biến môi trường tùy chọn `ATTENDANCE_STORAGE_PATH`.

### 2. Dịch vụ lưu trữ & giải mã ảnh điểm danh
- [attendance-storage.service.ts](file:///D:/Smart-Attendance-System/backend/src/attendance/services/attendance-storage.service.ts):
  - `saveAttendancePhoto(subjectCode, sessionDate, studentCode, attendanceId, imageBuffer)`: Mã hóa AES-256-GCM, ghi nguyên tử (.tmp $\rightarrow$ rename) và zero hóa buffer trong RAM.
  - `decryptAttendancePhoto(encryptedPath)`: Đọc và giải mã dữ liệu ảnh phục vụ streaming.
  - `deleteAttendancePhoto(encryptedPath)`: Xóa an toàn file ảnh trên đĩa.
- [attendance-storage.service.spec.ts](file:///D:/Smart-Attendance-System/backend/src/attendance/services/attendance-storage.service.spec.ts): Bộ unit tests bao quát 100% các kịch bản lưu, giải mã, chống giả mạo tag và xóa file.

### 3. Pipeline xử lý điểm danh (BullMQ Worker)
- [attendance.processor.ts](file:///D:/Smart-Attendance-System/backend/src/attendance/attendance.processor.ts):
  - Khi nhận ảnh check-in (`imageBase64`), tự động lưu file mã hóa vào thư mục tương ứng của môn học và ngày học.
  - Ghi nhận thông tin vào bảng `attendance_details` qua câu lệnh `$executeRaw` (bao gồm `image_path`, `confidence`, `recognition_result`, `ip_address`, `student_location` PostGIS Point).

### 4. API Lấy / Stream Ảnh Điểm Danh
- [attendance.service.ts](file:///D:/Smart-Attendance-System/backend/src/attendance/attendance.service.ts) & [attendance.controller.ts](file:///D:/Smart-Attendance-System/backend/src/attendance/attendance.controller.ts):
  - Endpoint: `GET /attendance/:attendanceId/image`
  - Quyền truy cập (RBAC):
    - **Admin**: Xem tất cả ảnh điểm danh.
    - **Giảng viên**: Xem ảnh của sinh viên trong các lớp mình phụ trách.
    - **Sinh viên**: Chỉ xem ảnh điểm danh của chính mình.
  - Response headers: `Content-Type: image/jpeg`, `Cache-Control: no-store, private`.

---

## 3. Kết Quả Kiểm Thử (Verification Results)

1. **Unit Tests Toàn Bộ Module Attendance (`npx jest src/attendance`)**:
   ```text
   PASS src/attendance/services/attendance-storage.service.spec.ts
   PASS src/attendance/live/attendance-event.relay.spec.ts
   PASS src/attendance/attendance.service.spec.ts
   PASS src/attendance/attendance.processor.spec.ts
   PASS src/attendance/attendance.controller.spec.ts
   PASS src/attendance/live/attendance-realtime.service.spec.ts

   Test Suites: 6 passed, 6 total
   Tests:       41 passed, 41 total
   ```
2. **Build TypeScript (`npm run build`)**:
   ```text
   > backend@0.0.1 build
   > nest build
   
   Build completed successfully with 0 errors.
   ```
