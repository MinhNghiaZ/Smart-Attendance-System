# 🗺️ Lộ trình Phát triển (Development Roadmap)

## Giai đoạn 1: Thiết lập cấu trúc & Bảo mật
- [ ] Xây dựng cấu trúc thư mục chuẩn: `components`, `hooks`, `services`, `types`, `utils`.
- [ ] Triển khai Middleware để kiểm soát quyền truy cập dựa trên JWT và `role_id`.
- [ ] Cấu hình Docker Compose để khởi chạy môi trường Front-end nhanh chóng.

## Giai đoạn 2: Phát triển giao diện Quản trị (PC)
- [ ] Xây dựng Layout dựa trên mẫu Adminator.
- [ ] Triển khai các bảng dữ liệu (Data Tables) cho User, Subject, Room sử dụng TanStack Table.
- [ ] Tích hợp biểu đồ Recharts cho Dashboard của Admin và Giáo viên.

## Giai đoạn 3: Phát triển giao diện Sinh viên (Mobile)
- [ ] Thiết kế giao diện Mobile-first với phong cách hiện đại (Blue-White).
- [ ] Xây dựng Hook `useCamera` để xử lý chụp ảnh tỉ lệ 1:1 (hỗ trợ nén ảnh).
- [ ] Xây dựng Hook `useLocation` để lấy tọa độ địa lý mà không hiển thị phạm vi bán kính cho người dùng.

## Giai đoạn 4: Tích hợp & Kiểm thử logic 2 lớp
- [ ] Kết nối API gửi ảnh dưới dạng Multipart/form-data và dữ liệu tọa độ.
- [ ] Kiểm tra logic so sánh tọa độ và nhận diện khuôn mặt từ Backend phản hồi.
- [ ] Xử lý các kịch bản lỗi: Sai khuôn mặt, ngoài vùng tọa độ, hoặc hết thời gian điểm danh.
