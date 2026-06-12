# 🗄️ Cấu trúc Dữ liệu (Database Schema)

Dựa trên file `SAS_DB_SQL (1).sql`, dưới đây là các thực thể (Entities) cốt lõi mà Frontend cần lưu ý khi định nghĩa TypeScript Interfaces/Types và gọi API.

## 1. Master Data & Users
- **`user` & `role`**: Quản lý thông tin người dùng cơ bản và quyền (`admin`, `lecturer`, `student`).
  - *Lưu ý (Hybrid Auth)*: Vẫn giữ nguyên cột `username` và `password` nhưng cấu hình cho phép để trống (`NULLABLE`). Chức năng này làm cổng đăng nhập "cửa sau" (Backdoor) dự phòng dành riêng cho Admin. Các tài khoản Google tự động sinh ra sẽ có `password = NULL`. Vẫn thêm cột `avatar_url` và `google_id` như thường.
- **`student_profile` & `lecturer_profile`**: 
  - Sinh viên có `face_embedding` (dữ liệu nhận diện khuôn mặt). Frontend không tải trực tiếp embedding này, nhưng cần biết khi nào sinh viên chưa đăng ký khuôn mặt để điều hướng ép buộc luồng đăng ký.
- **`subject` & `semester`**: Quản lý môn học và học kỳ.
- **`room`**: Phòng học với tọa độ `latitude`, `longitude` và `radius`. 

## 2. Quản lý Lớp học (Class Management)
- **`class_section`**: Lớp học phần (chứa Môn học, Học kỳ, Giảng viên).
- **`section_schedule`**: Lịch học lặp lại định kỳ của lớp (Thứ mấy, Từ giờ nào tới giờ nào, Phòng nào).
- **`enrollment`**: Sinh viên đăng ký vào lớp học phần (`student_id` + `section_id`).
- **`class_session`**: **Thực thể quan trọng nhất cho Điểm danh**. Đây là buổi học thực tế diễn ra vào một ngày cụ thể. Frontend Mobile sẽ lấy danh sách các session trong ngày này để hiển thị cho sinh viên chọn điểm danh.

## 3. Quản lý Điểm danh (Attendance Transaction)
- **`attendance`**: Ghi nhận kết quả điểm danh của từng sinh viên cho từng buổi học (`session_id` + `enrollment_id`).
  - Trạng thái: `present`, `absent`, `late`, `excused`, `pending`.
  - Phương thức: `face_recognition`, `location`, `manual`.
- **`captured_images`**: Lưu trữ ảnh check-in thực tế của sinh viên, độ tin cậy (`confidence`) và logs thiết bị/IP.

## 💡 Frontend Action Items từ Database
1. Sẽ cần tạo thư mục `src/types/models.ts` chứa các Interface TypeScript map 1-1 với các bảng này để có Type-Safety tuyệt đối khi dùng Axios/Fetch.
2. Dữ liệu phức tạp nhất sẽ là giao diện chi tiết lớp học của Giáo viên (cần Join giữa `class_section`, `enrollment`, `class_session` và `attendance` để vẽ bảng điểm danh).
