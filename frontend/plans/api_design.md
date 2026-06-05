# 📡 Thiết kế Cấu trúc API (API Endpoints & Payloads)

Dưới đây là thiết kế chi tiết cho các luồng API Routes chính (`/api/...`) đóng vai trò xử lý logic Backend.

## 1. Xác thực (Authentication)
**`POST /api/auth/login`**
- **Mục đích**: Đăng nhập, trả về HttpOnly Cookie.
- **Payload**: `{ username, password }`
- **Response Success**: `200 OK`, tự động Set-Cookie `sas_token=...; HttpOnly; Path=/; Max-Age=86400; Secure; SameSite=Strict`. Body: `{ role_name: "student" | "admin" | "lecturer" }`

**`POST /api/auth/logout`**
- **Mục đích**: Xóa phiên đăng nhập.
- **Response Success**: Xóa Cookie `sas_token`.

## 2. Luồng Sinh viên (Student Flows)
**`POST /api/students/face-register`**
- **Mục đích**: Sinh viên cập nhật `face_embedding` lần đầu tiên.
- **Headers**: `Content-Type: multipart/form-data`
- **Payload**: 
  - `image`: File ảnh (JPEG/PNG) — **1 ảnh thẳng duy nhất**, đã được resize vuông từ Client.
- **Tiền kiểm tra (Frontend)**: Hệ thống kiểm tra khuôn mặt detect khuôn mặt real-time trên camera trước khi cho phép chụp (chỉ check sự hiện diện).
- **Xử lý phía Server**: AI Service chạy **MiniFASNetV2** kiểm tra liveness (chống ảnh giả) → nếu REAL thì trích xuất embedding bằng InsightFace → lưu vào `student_profile`.
- **Response Success**: `200 OK`, Cập nhật thành công vào bảng `student_profile`.

**`GET /api/students/today-sessions`**
- **Mục đích**: Lấy danh sách các lớp học cần điểm danh trong ngày hôm nay của một sinh viên (dùng cho Dashboard).
- **Trích xuất**: `student_id` lấy trực tiếp từ JWT Token (chứ không nhận từ body để tránh gian lận).

## 3. Luồng Điểm danh 2 Lớp (2-Factor Attendance)
**`POST /api/attendance/checkin`**
- **Mục đích**: Nhận dữ liệu điểm danh thực tế (Hình ảnh + GPS).
- **Headers**: `Content-Type: multipart/form-data`
- **Payload**:
  - `session_id` (String)
  - `latitude` (Float/String)
  - `longitude` (Float/String)
  - `image` (File)
- **Tiền kiểm tra (Frontend)**: **Hệ thống kiểm tra khuôn mặt** detect khuôn mặt real-time trên camera trước khi cho phép chụp (chỉ check sự hiện diện, KHÔNG check liveness).
- **Logic xử lý phía Server**:
  1. Trích xuất `student_id` từ Token.
  2. Truy vấn Database bảng `room` dựa vào `session_id` để lấy tọa độ phòng học và `radius`.
  3. Tính toán khoảng cách (Haversine formula). Nếu quá khoảng cách -> Trả lỗi `location_rejected`.
  4. **Liveness Check**: Gửi `image` cho AI Service → **MiniFASNetV2** kiểm tra ảnh thật/giả. Nếu FAKE → reject `403 Forbidden`.
  5. **Face Recognition**: Gửi `image` + `face_embedding` của sinh viên cho InsightFace xác thực khuôn mặt.
  6. Nếu khớp -> Kiểm tra thời gian để ghi vào bảng `attendance` (trạng thái `present` hoặc `late`) và bảng `captured_images`.
- **Response Success**: `200 OK`, `{ message: "Attendance marked successfully", status: "present" | "late", confidence: 0.98 }` (Trả về status để UI Client báo màu xanh/cam).

## 4. Luồng Giáo viên (Lecturer Flows)
**`GET /api/lecturer/classes`**
- **Mục đích**: Lấy danh sách các lớp học phần (`class_section`) mà Giáo viên được phân công giảng dạy.
- **Trích xuất**: `lecturer_id` được trích xuất an toàn từ JWT Token (tránh việc truyền ID qua body/params).
- **Response Success**: `200 OK`, Danh sách lớp học kèm thông tin môn học, học kỳ và số lượng sinh viên.
