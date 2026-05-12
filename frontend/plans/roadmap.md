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
- [ ] Trang Môn học & Học kỳ (`/admin/subjects`): CRUD môn học, gán sinh viên.
- [ ] Trang Phòng học & GPS (`/admin/rooms`): Quản lý phòng, tọa độ, bán kính.
- [ ] Trang Cài đặt (`/admin/settings`): Cấu hình hệ thống.
- [ ] Kết nối API thực tế: Thay thế mock data bằng TanStack Query + backend endpoints.
- [ ] Tích hợp biểu đồ Recharts cho Dashboard phân tích chuyên cần.

## Giai đoạn 3: Phát triển giao diện Sinh viên (Mobile)
- [ ] Thiết kế giao diện Mobile-first theo mockup có sẵn.
- [ ] Xây dựng Hook `useCamera` để xử lý chụp ảnh tỉ lệ 1:1 (hỗ trợ nén ảnh).
- [ ] Xây dựng Hook `useLocation` để lấy tọa độ địa lý.
- [ ] Dashboard cá nhân: Lịch học, trạng thái điểm danh.
- [ ] Luồng điểm danh 2 lớp (Face + GPS).

## Giai đoạn 4: Tích hợp & Kiểm thử logic 2 lớp
- [ ] Kết nối API gửi ảnh dưới dạng Multipart/form-data và dữ liệu tọa độ.
- [ ] Kiểm tra logic so sánh tọa độ và nhận diện khuôn mặt từ Backend phản hồi.
- [ ] Xử lý các kịch bản lỗi: Sai khuôn mặt, ngoài vùng tọa độ, hoặc hết thời gian điểm danh.
