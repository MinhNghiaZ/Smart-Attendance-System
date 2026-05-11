# 📑 Yêu cầu Sản phẩm (Product Requirements Document)

## 1. Tổng quan dự án
Dự án tập trung vào việc xây dựng hệ thống điểm danh thông minh sử dụng xác thực hai lớp: Nhận diện khuôn mặt và Vị trí địa lý (GPS). 
Hệ thống phân hóa rõ rệt trải nghiệm người dùng: Sinh viên ưu tiên thiết bị di động, trong khi Admin và Giáo viên tập trung vào quản lý trên máy tính (PC).

## 2. Sơ đồ chức năng theo Vai trò (User Roles)
Dựa trên cơ sở dữ liệu `smart_attendance` đã thiết lập, các tính năng được phân bổ như sau:

### A. Vai trò Admin (Giao diện PC - Mẫu Adminator)
- **Quản lý Master Data**: Thêm/Xóa/Sửa thông tin user (Giáo viên, Sinh viên).
- **Quản lý danh mục**: subject (Môn học), semester (Học kỳ) và room (Phòng học với tọa độ GPS).
- **Quản trị hệ thống**: Gán quyền (user_role) và cấu hình các tham số hệ thống.
- **Bảng phân tích (Analytics)**: Theo dõi tỷ lệ chuyên cần toàn trường thông qua các biểu đồ trực quan (Recharts).
- **Điểm danh thủ công**: Có quyền ghi đè hoặc bổ sung dữ liệu điểm danh trong bảng `attendance` khi có sự cố.

### B. Vai trò Giáo viên (Giao diện PC - Phiên bản thứ cấp)
- **Quản lý lớp học**: Xem danh sách các `class_section` được phân công dạy.
- **Lịch giảng dạy**: Theo dõi `section_schedule` và các `class_session` thực tế.
- **Điểm danh thủ công**: Điểm danh bù cho sinh viên trong lớp mình phụ trách (Cập nhật trạng thái present, absent, late, excused).
- **Báo cáo**: Theo dõi tiến độ đi học của sinh viên trong từng lớp cụ thể.

### C. Vai trò Sinh viên (Giao diện Mobile - Ưu tiên hàng đầu)
- **Đăng ký khuôn mặt lần đầu**: Chụp ảnh để tạo face_embedding lưu vào `student_profile`.
- **Dashboard cá nhân**: Xem lịch học trong ngày và trạng thái điểm danh hiện tại.
- **Điểm danh 2 lớp**:
  - *Lớp 1 (Face)*: Chụp ảnh selfie tỉ lệ 1:1, gửi về Backend xử lý.
  - *Lớp 2 (Location)*: Hệ thống tự động lấy tọa độ GPS ngầm để so sánh với bán kính của room.
- **Lịch sử học tập**: Tra cứu lại toàn bộ quá trình điểm danh cá nhân qua bảng `attendance`.

## 3. Chiến lược & Trải nghiệm người dùng (UX)
- **Hình ảnh**: Ảnh chụp từ Mobile sẽ được nén và resize về tỉ lệ vuông (Square) trước khi gửi để tối ưu băng thông.
- **Vị trí**: Tọa độ GPS sẽ được lấy với độ chính xác cao nhất (High Accuracy) và gửi kèm theo ID của buổi học (`session_id`).
