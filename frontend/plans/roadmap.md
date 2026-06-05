# 🗺️ Lộ trình Phát triển (Development Roadmap)

## Giai đoạn 1: Thiết lập cấu trúc & Bảo mật ✅
- [x] Xây dựng cấu trúc thư mục chuẩn: `_components`, `_hooks`, `_types`, `_utils` cho mỗi route.
- [x] Thiết lập Layout Admin: Sidebar (Lucide icons), Header (theme toggle), AdminLayoutWrapper.
- [x] Hệ thống Theme Light/Dark Mode hoàn chỉnh (CSS Variables + localStorage).
- [ ] Triển khai Middleware để kiểm soát quyền truy cập dựa trên JWT và `role_id`.
- [ ] Cấu hình Docker Compose để khởi chạy môi trường Front-end nhanh chóng.

## Giai đoạn 2: Phát triển giao diện Quản trị (PC) 🔄
- [x] Xây dựng Dashboard: Stats Cards gradient, bảng giám sát lớp học.
- [x] Trang Quản lý Lớp học (`/admin/classes`): Danh sách, sort theo trạng thái, hiển thị lịch học.
- [x] Trang Chi tiết Lớp (`/admin/classes/[id]`): Bảng điểm danh thủ công Radio (SmartPresence DNA).
- [x] Trang Quản lý Người dùng (`/admin/users`): Bảng, Slide-over panel, Face Data, reset password, khóa tài khoản.
- [x] Tái cấu trúc (Refactor): Tách toàn bộ code thành _components/_hooks/_types/_utils.
- [x] Trang Môn học & Học kỳ (`/admin/subjects`): Giao diện danh sách, tab chuyển đổi, tìm kiếm (mock data).
- [x] Trang Phòng học & GPS (`/admin/rooms`): Giao diện danh sách phòng, tọa độ GPS (mock data).
- [x] Tích hợp **Hệ thống chuyển đổi ngôn ngữ (i18n)** cho tất cả các trang giao diện Quản trị.
- [x] Tinh chỉnh Header: Tích hợp nút đổi ngôn ngữ, loại bỏ nút thông báo, thay thế dropdown profile bằng nút Đăng xuất (Logout) trực tiếp.
- [x] Cải tiến Thanh tìm kiếm Header: Tìm kiếm lớp học (Mã môn) & Người dùng (Họ tên, MSSV, Email) và hiển thị tối đa 3 kết quả chính xác nhất, hỗ trợ nhấp để chuyển hướng nhanh.
- [x] Cập nhật Logo EIU căn giữa duy nhất ở chân Sidebar Admin.
- [ ] Trang Cài đặt (`/admin/settings`): Cấu hình hệ thống.
- [ ] Kết nối API thực tế: Thay thế mock data bằng TanStack Query + backend endpoints.
- [ ] Tích hợp biểu đồ Recharts cho Dashboard phân tích chuyên cần.

## Giai đoạn 3: Phát triển giao diện Sinh viên (Mobile) ✅
- [x] Thiết kế giao diện Mobile-first: StudentLayoutWrapper, MobileHeader, BottomTabBar.
- [x] Xây dựng Hook `useCheckin` xử lý luồng Face + GPS.
- [x] Dashboard cá nhân: DashboardHeader, TimeStatusCard, TodaySchedule, LocationGuide.
- [x] Luồng điểm danh 2 lớp (Face + GPS): StepIndicator, FaceVerifyStep, LocationVerifyStep, SuccessResult, CameraErrorState.
- [x] Tích hợp **Hệ thống kiểm tra khuôn mặt** (short-range) cho face detection real-time trên camera (chỉ check sự hiện diện khuôn mặt).
- [x] Đăng ký khuôn mặt (`face-register`): Chụp **1 ảnh thẳng** duy nhất.
- [x] Lịch sử điểm danh (`history`): AttendanceSummary, HistoryList, bộ lọc theo trạng thái.
- [x] Refactor `face-register/page.tsx` thành module hóa (_components/_types/_utils/_hooks).
- [x] Tích hợp **Hệ thống chuyển đổi ngôn ngữ (i18n)** cho giao diện Sinh viên (Mobile) bao gồm trang Lịch sử, Đăng ký khuôn mặt, Điểm danh & Xác thực vị trí (không đề cập tên công nghệ cụ thể).

## Giai đoạn 4: Tích hợp & Kiểm thử logic 2 lớp
- [ ] Kết nối API gửi ảnh dưới dạng Multipart/form-data và dữ liệu tọa độ.
- [ ] Kiểm tra logic so sánh tọa độ và nhận diện khuôn mặt từ Backend phản hồi.
- [ ] Xử lý các kịch bản lỗi: Sai khuôn mặt, ngoài vùng tọa độ, hoặc hết thời gian điểm danh.

## Giai đoạn 5: Tích hợp Import/Export dữ liệu (Excel .xlsx)
- [ ] Cài đặt thư viện hỗ trợ: `exceljs` cho cả Frontend và Backend.
- [ ] Phát triển tính năng **Export Excel** ở Frontend: Lấy dữ liệu điểm danh lớp học từ API, tạo file Excel định dạng chuyên nghiệp (có màu sắc, độ rộng cột tự động) trực tiếp trên client để tải về.
- [ ] Phát triển tính năng **Import danh sách người dùng** ở Backend: 
  - Giao diện Admin cho phép tải lên file Excel (.xlsx). Có thể tải chính file Export làm mẫu.
  - Backend NestJS tiếp nhận file, sử dụng `exceljs` để kiểm tra tính hợp lệ dữ liệu (Validate) từng dòng và trả về danh sách lỗi cụ thể (nếu có).
  - Ghi hàng loạt (Bulk Insert/Update) dữ liệu hợp lệ vào Database.
