# 📑 Yêu cầu Sản phẩm (Product Requirements Document)

## 1. Tổng quan dự án
Dự án tập trung vào việc xây dựng hệ thống điểm danh thông minh sử dụng **Xác thực 3 lớp (Three-layer validation)**: Lọc mạng nội bộ (Campus Network/IP), Vị trí địa lý (GPS Geofencing), và Nhận diện khuôn mặt sinh trắc học (Facial Recognition). 
Hệ thống phân hóa rõ rệt trải nghiệm người dùng: Sinh viên ưu tiên thiết bị di động, trong khi Admin và Giáo viên tập trung vào quản lý trên máy tính (PC).

**Dự án kế thừa DNA thiết kế từ [SmartPresence](https://github.com/MinhNghiaZ/SmartPresence)** — đặc biệt là hệ thống điểm danh thủ công bằng Radio Buttons (Present/Late/Absent) và cấu trúc quản lý môn học theo ngày.

## 2. Sơ đồ chức năng theo Vai trò (User Roles)
Dựa trên cơ sở dữ liệu `smart_attendance` đã thiết lập, các tính năng được phân bổ như sau:

### A. Vai trò Admin (Giao diện PC — Thiết kế riêng SmartPresence DNA)
- **Dashboard** ✅: Thẻ thống kê gradient (Tổng lớp, Sinh viên, Chuyên cần, Ca đang diễn ra), bảng giám sát lớp học trực tiếp.
- **Quản lý Lớp học** ✅: Danh sách tất cả lớp, sắp xếp ưu tiên lớp đang diễn ra, hiển thị lịch học (ngày + giờ), tiến độ sĩ số.
- **Chi tiết Lớp & Điểm danh thủ công** ✅: Danh sách sinh viên, phương thức điểm danh (AI/Thủ công/Chưa điểm danh), Radio Buttons chuyển đổi trạng thái (Có mặt/Trễ/Vắng) với hiệu ứng glow.
- **Quản lý Người dùng** ✅: Bảng danh sách (Avatar, MSSV, Vai trò, Face Data, Chuyên cần, Trạng thái Active/Disabled), Slide-over panel chỉnh sửa (Tên, Môn học, Reset mật khẩu, Khóa tài khoản).
- **Quản lý danh mục**: `subject` (Môn học), `semester` (Học kỳ), `room` (Phòng học với tọa độ GPS), và **Quản lý hạ tầng mạng (`allowed_network`)** để cấu hình các dải IP Wi-Fi hợp lệ của trường.
- **Bảng phân tích (Analytics)**: Theo dõi tỷ lệ chuyên cần toàn trường thông qua các biểu đồ trực quan.
- **Nhập/Xuất dữ liệu (Import/Export Excel)**: *(Giữ nguyên theo cấu trúc cơ bản, không thực hiện Import danh sách lớp phức tạp)*
  - Xuất báo cáo điểm danh của lớp học ra file Excel (.xlsx) được định dạng trực quan (màu sắc theo trạng thái Có mặt/Trễ/Vắng).
  - Nhập (Import) danh sách **người dùng (sinh viên, giảng viên)** từ file Excel (.xlsx) qua backend kiểm tra tính hợp lệ (validation) trước khi ghi vào Database. Sử dụng chung một định dạng cấu trúc cột giữa Import/Export để tối ưu hóa trải nghiệm.

### B. Vai trò Giáo viên (Giao diện PC - Phiên bản thứ cấp)
- **Quản lý lớp học**: Xem danh sách các `class_section` được phân công dạy.
- **Lịch giảng dạy**: Theo dõi `section_schedule` và các `class_session` thực tế.
- **Điểm danh thủ công**: Điểm danh bù cho sinh viên trong lớp mình phụ trách (Cập nhật trạng thái present, absent, late, excused).
- **Giải quyết khiếu nại (Dispute Resolution)**: Cung cấp portal để duyệt các đơn khiếu nại điểm danh từ sinh viên. Giảng viên có thể xem xét ảnh chụp lỗi (logs), đọc lý do, và thực hiện phê duyệt/từ chối để ghi đè trạng thái điểm danh thủ công.
- **Báo cáo**: Theo dõi tiến độ đi học của sinh viên trong từng lớp cụ thể.

### C. Vai trò Sinh viên (Giao diện Mobile - Ưu tiên hàng đầu)
- **Đăng ký khuôn mặt lần đầu**: Chụp **1 ảnh thẳng** duy nhất để tạo face_embedding lưu vào `student_profile`.
- **Dashboard cá nhân**: Xem lịch học trong ngày và trạng thái điểm danh hiện tại.
- **Điểm danh 3 lớp (Three-layer Check-in)**:
  - *Lớp 1 (Network)*: Kiểm tra địa chỉ IP hiện tại có thuộc whitelist `allowed_network` của khuôn viên trường hay không.
  - *Lớp 2 (Location)*: Lấy tọa độ GPS tự động so sánh với bán kính của `room`.
  - *Lớp 3 (Face)*: Frontend sử dụng **MediaPipe như một "Condition Switch"** để phát hiện có khuôn mặt thực trong khung hình. Khi thỏa điều kiện, hệ thống tiến hành **lấy mẫu đa khung hình theo thời gian thực (real-time web-camera frame sampling)** gửi về Backend. Backend sẽ xử lý Liveness và Xác thực khuôn mặt.
- **Lịch sử học tập**: Tra cứu lại toàn bộ quá trình điểm danh cá nhân.
- **Khiếu nại điểm danh (Dispute Submission)**: Nộp đơn khiếu nại trực tuyến kèm theo bằng chứng (nếu AI nhận diện sai hoặc gặp sự cố mạng/GPS) để giảng viên xem xét.

## 3. Chiến lược & Trải nghiệm người dùng (UX)
- **Thiết kế**: Font Oswald (Heading) + Inter (Body), bo góc 20px, Dark/Light theme.
- **Icons**: Lucide React — đồng bộ toàn bộ giao diện, chuyên nghiệp.
- **Hình ảnh**: Ảnh chụp từ Mobile sẽ được nén và resize về tỉ lệ vuông (Square) trước khi gửi để tối ưu băng thông.
- **Face Detection (Frontend - MediaPipe Condition Switch)**: Trực tiếp chạy mô hình **MediaPipe** trên trình duyệt của thiết bị người dùng. Mục đích **duy nhất** là để phát hiện (detect) xem có khuôn mặt xuất hiện đúng trong khung hình hay không. Nó hoạt động như một công tắc điều kiện (Condition Switch) để kích hoạt quá trình gửi frame ảnh, KHÔNG tham gia đánh giá Liveness hay danh tính.
- **Face Recognition & Liveness Check (Backend)**: Đóng vai trò quyết định. Tiếp nhận các frame hình (frame sampling) từ client gửi lên. Chạy **MiniFASNetV2** (Silent-Face-Anti-Spoofing) để kiểm tra ảnh thật/giả (chống gian lận bằng ảnh in/màn hình) rồi nhận diện danh tính bằng **InsightFace**.
- **Vị trí**: Tọa độ GPS sẽ được lấy với độ chính xác cao (High Accuracy) và đối chiếu với tọa độ gốc kèm theo ID buổi học.
- **Mạng**: Cơ chế kiểm tra IP silent ở background, phản hồi tức thì cho sinh viên nếu đang dùng mạng di động ngoài trường.
- **Cấu trúc code**: Mỗi route được module hóa thành `_components/`, `_hooks/`, `_types/`, `_utils/` — page.tsx chỉ là orchestrator.
