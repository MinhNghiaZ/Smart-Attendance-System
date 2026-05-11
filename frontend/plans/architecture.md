# 🏗️ Kiến trúc Hệ thống (Architecture Blueprint)

## 1. Kiến trúc Công nghệ (Tech Stack)
- **Framework**: Next.js 15 (App Router) với TypeScript để quản lý mã nguồn chặt chẽ.
- **Styling**: Tailwind CSS kết hợp với Shadcn/UI 
  - *Admin & Teacher*: Custom theo template [Adminator](https://preview.colorlib.com/theme/adminator/index.html). Tối ưu hóa cho màn hình lớn (PC/Tablet).
  - *Student*: Triển khai theo bản thiết kế UI Mockup có sẵn tại `c:\Users\Maytinh\Desktop\Smart-Attendance-System\frontend\plans\Screen_Plan\c50264be-398f-41f8-9840-62069211edbc.png`. Phải đảm bảo trải nghiệm Responsive 100%, Mobile-first.
- **Quản lý trạng thái**: 
  - `Zustand`: Global State (UI state, current user, theme).
  - `TanStack Query`: Server State (Fetching, caching, mutations).
- **Xác thực**: JWT lưu trữ trong HttpOnly Cookie để đảm bảo an toàn tối đa.
- **Xử lý dữ liệu**: Multipart/form-data cho hình ảnh khuôn mặt và `Zod` để xác thực dữ liệu đầu vào.
- **Triển khai**: Docker để nhất quán môi trường phát triển và vận hành.

## 2. Chiến lược xử lý Dữ liệu Đặc thù & Bảo mật
- **Bảo mật Tọa độ**: Ẩn toàn bộ thông tin về bán kính phòng học (radius) ở phía Front-end để ngăn chặn hành vi gian lận (cheat) tọa độ. Tọa độ client sẽ được gửi nguyên bản lên server để xác thực ngầm.
- **Tối ưu Băng thông**: Tự động nén ảnh và crop ảnh ở client-side (square ratio 1:1) trước khi truyền tải qua request `multipart/form-data`.
- **Bảo mật Phân quyền**: Sử dụng Next.js Middleware chặn/chuyển hướng các request truy cập trái phép dựa trên `role_id` trích xuất từ JWT token ở HttpOnly Cookie.
