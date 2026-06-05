# 📑 Yêu cầu Sản phẩm (Product Requirements Document)

## 1. Tổng quan dự án
Dự án tập trung vào việc xây dựng hệ thống điểm danh thông minh sử dụng xác thực hai lớp: Nhận diện khuôn mặt và Vị trí địa lý (GPS). 
Hệ thống phân hóa rõ rệt trải nghiệm người dùng: Sinh viên ưu tiên thiết bị di động, trong khi Admin và Giáo viên tập trung vào quản lý trên máy tính (PC).

**Dự án kế thừa DNA thiết kế từ [SmartPresence](https://github.com/MinhNghiaZ/SmartPresence)** — đặc biệt là hệ thống điểm danh thủ công bằng Radio Buttons (Present/Late/Absent) và cấu trúc quản lý môn học theo ngày.

## 2. Sơ đồ chức năng theo Vai trò (User Roles)
Dựa trên cơ sở dữ liệu `smart_attendance` đã thiết lập, các tính năng được phân bổ như sau:

### A. Vai trò Admin (Giao diện PC — Thiết kế riêng SmartPresence DNA)
- **Dashboard** ✅: Thẻ thống kê gradient (Tổng lớp, Sinh viên, Chuyên cần, Ca đang diễn ra), bảng giám sát lớp học trực tiếp.
- **Quản lý Lớp học** ✅: Danh sách tất cả lớp, sắp xếp ưu tiên lớp đang diễn ra, hiển thị lịch học (ngày + giờ), tiến độ sĩ số.
- **Chi tiết Lớp & Điểm danh thủ công** ✅: Danh sách sinh viên, phương thức điểm danh (AI/Thủ công/Chưa điểm danh), Radio Buttons chuyển đổi trạng thái (Có mặt/Trễ/Vắng) với hiệu ứng glow.
- **Quản lý Người dùng** ✅: Bảng danh sách (Avatar, MSSV, Vai trò, Face Data, Chuyên cần, Trạng thái Active/Disabled), Slide-over panel chỉnh sửa (Tên, Môn học, Reset mật khẩu, Khóa tài khoản).
- **Quản lý danh mục**: subject (Môn học), semester (Học kỳ) và room (Phòng học với tọa độ GPS).
- **Bảng phân tích (Analytics)**: Theo dõi tỷ lệ chuyên cần toàn trường thông qua các biểu đồ trực quan.
- **Nhập/Xuất dữ liệu (Import/Export Excel)**:
  - Xuất báo cáo điểm danh của lớp học ra file Excel (.xlsx) được định dạng trực quan (màu sắc theo trạng thái Có mặt/Trễ/Vắng).
  - Nhập (Import) danh sách người dùng (sinh viên, giảng viên) từ file Excel (.xlsx) qua backend kiểm tra tính hợp lệ (validation) trước khi ghi vào Database. Sử dụng chung một định dạng cấu trúc cột giữa Import và Export để tối ưu hóa trải nghiệm người dùng.

### B. Vai trò Giáo viên (Giao diện PC - Phiên bản thứ cấp)
- **Quản lý lớp học**: Xem danh sách các `class_section` được phân công dạy.
- **Lịch giảng dạy**: Theo dõi `section_schedule` và các `class_session` thực tế.
- **Điểm danh thủ công**: Điểm danh bù cho sinh viên trong lớp mình phụ trách (Cập nhật trạng thái present, absent, late, excused).
- **Báo cáo**: Theo dõi tiến độ đi học của sinh viên trong từng lớp cụ thể.

### C. Vai trò Sinh viên (Giao diện Mobile - Ưu tiên hàng đầu)
- **Đăng ký khuôn mặt lần đầu**: Chụp **1 ảnh thẳng** duy nhất để tạo face_embedding lưu vào `student_profile`.
- **Dashboard cá nhân**: Xem lịch học trong ngày và trạng thái điểm danh hiện tại.
- **Điểm danh 2 lớp**:
  - *Lớp 1 (Face)*: Frontend sử dụng **Hệ thống kiểm tra khuôn mặt** để detect khuôn mặt real-time trên camera (chỉ kiểm tra sự hiện diện). Khi có khuôn mặt, chụp ảnh selfie tỉ lệ 1:1 gửi về Backend. AI Service chạy **MiniFASNetV2** kiểm tra liveness (chống ảnh in, ảnh màn hình) rồi nhận diện khuôn mặt bằng InsightFace.
  - *Lớp 2 (Location)*: Hệ thống tự động lấy tọa độ GPS ngầm để so sánh với bán kính của room.
- **Lịch sử học tập**: Tra cứu lại toàn bộ quá trình điểm danh cá nhân qua bảng `attendance`.

## 3. Chiến lược & Trải nghiệm người dùng (UX)
- **Thiết kế**: Font Oswald (Heading) + Inter (Body), bo góc 20px, Dark/Light theme.
- **Icons**: Lucide React — đồng bộ toàn bộ giao diện, chuyên nghiệp.
- **Hình ảnh**: Ảnh chụp từ Mobile sẽ được nén và resize về tỉ lệ vuông (Square) trước khi gửi để tối ưu băng thông.
- **Face Detection (Frontend)**: Sử dụng **Hệ thống kiểm tra khuôn mặt** chạy trực tiếp trên trình duyệt để phát hiện khuôn mặt real-time trước khi cho phép chụp. Chỉ kiểm tra sự hiện diện khuôn mặt — KHÔNG kiểm tra danh tính hay liveness.
- **Liveness Check (AI Service)**: **MiniFASNetV2** (Silent-Face-Anti-Spoofing) chạy trên server kiểm tra ảnh thật/giả, chống gian lận bằng ảnh in hoặc ảnh màn hình.
- **Vị trí**: Tọa độ GPS sẽ được lấy với độ chính xác cao nhất (High Accuracy) và gửi kèm theo ID của buổi học (`session_id`).
- **Cấu trúc code**: Mỗi route được module hóa thành `_components/`, `_hooks/`, `_types/`, `_utils/` — page.tsx chỉ là orchestrator.
