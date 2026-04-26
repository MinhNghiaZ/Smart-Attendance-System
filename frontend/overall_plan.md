# Smart Attendance System: Kế Hoạch Xây Dựng Tổng Thể

Tài liệu này ghi lại toàn bộ quá trình hiện đại hóa và xây dựng lại hệ thống "SmartPresence" từ đầu bằng các công nghệ mới nhất.

## 1. Mục Tiêu Dự Án
Chuyển đổi dự án điểm danh (SmartPresence) từ mã nguồn cũ sang một kiến trúc hiện đại, có khả năng mở rộng cao, giao diện chuyên nghiệp (Horizon UI) và hiệu suất tối đa.

## 2. Stack Công Nghệ Lựa Chọn
- **Framework:** Next.js 16+ (Sử dụng App Router).
- **Styling:** Tailwind CSS v4 (tích hợp trực tiếp token thiết kế qua `@theme`).
- **Giao diện (UI System):** Dựa trên Horizon UI (Glassmorphism, Navy Dark Mode).
- **Biểu đồ (Charts):** Recharts kết hợp với Tremor Raw (Hiệu năng cao, mượt mà).
- **Đa ngôn ngữ (i18n):** `next-intl` (Chạy hoàn toàn local tĩnh, hỗ trợ VI/EN).
- **Quản lý State & Layout:** React Context API (`ThemeContext`, `AuthContext`).
- **Icons:** `react-icons` (Material Design).

## 3. Cấu Trúc Kiến Trúc (Feature-Sliced Design)
Dự án áp dụng mô hình kiến trúc module hóa cực kỳ nghiêm ngặt:
- Chia ứng dụng thành 3 phân hệ chính dựa trên Role: **Admin**, **Teacher**, **Student**.
- Mỗi phân hệ (nằm trong `src/app/[locale]/[role]/`) sẽ hoàn toàn độc lập, chứa riêng các thư mục:
  - `components/`: UI Component đặc thù của Role đó.
  - `utils/`: Hàm tiện ích, API calls, hoặc mock services.
  - `types/`: Kiểu dữ liệu đặc thù.
- Các UI Components dùng chung (như Card, Badge, Widget) được đặt ở `src/components/` để đảm bảo tính nhất quán trên toàn hệ thống.

## 4. Quá Trình Đã Triển Khai
1. **Thiết lập Base:** Khởi tạo Next.js, xóa bỏ hệ thống cũ, cài đặt Tailwind v4 và tích hợp toàn bộ bảng màu, font chữ, hiệu ứng của Horizon UI vào `globals.css`.
2. **Cơ chế Dark/Light Mode:** Xây dựng `ThemeContext` xử lý mượt mà chuyển đổi Sáng/Tối mà không gặp lỗi Hydration của Next.js (bằng cách dùng `.dark` class trên thẻ `html`).
3. **Đa Ngôn Ngữ (i18n):** Tích hợp `next-intl` với cấu trúc thư mục dạng `/[locale]/...`. Chuyển đổi ngôn ngữ không cần tải lại toàn bộ trang (sử dụng Client Router thay vì Server Reload).
4. **Layout Động:**
   - Xây dựng Sidebar thông minh (tự động thay đổi menu theo cấu hình `routes.tsx`).
   - Xây dựng Navbar hỗ trợ tìm kiếm, chuyển giao diện, đổi ngôn ngữ.
5. **Dashboard Analytics:** Tích hợp các Widget tổng quan và hệ thống biểu đồ AreaChart, BarChart để trực quan hóa dữ liệu điểm danh.

## 5. Các Bước Tiếp Theo
- Xây dựng các trang nghiệp vụ chi tiết cho Admin (Quản lý Sinh viên, Giáo viên, Khóa học).
- Chuyển đổi mô hình quản lý dữ liệu sang hướng "Đại học tín chỉ" (xem thêm tài liệu `credit_based_plan.md`).
- Xây dựng giao diện dành riêng cho Giảng Viên và Sinh Viên (có thể dùng Bottom Navigation cho Sinh viên để tối ưu thao tác trên di động).
