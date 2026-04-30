# Rebuild Analytics Page & Fix Dark Mode Tooltip

## Goal
Tái cấu trúc (đập đi xây lại) toàn bộ trang Analytics (`admin/analytics/page.tsx`) theo yêu cầu:
1. **Sửa lỗi màu chữ Tooltip (Dark Mode):** Sửa lỗi chữ tối trên nền tối ở các biểu đồ (như trong ảnh cung cấp).
2. **Giao diện 1 trang (No scroll):** Bố cục lại toàn bộ màn hình để hiển thị đầy đủ thông tin phân tích cho 1 lớp học trên một màn hình duy nhất, không có thanh cuộn dọc cho toàn trang (chỉ cuộn bên trong các bảng dữ liệu nếu danh sách quá dài).

## User Review Required
> [!IMPORTANT]
> **Thay đổi bố cục (Layout Redesign):** Để nhét toàn bộ Widget, Biểu đồ và 2 Bảng dữ liệu vào cùng 1 màn hình mà không cần cuộn trang, hệ thống sẽ sử dụng layout Grid tận dụng tối đa chiều cao màn hình (`h-[calc(100vh-100px)]`). Các phần tử sẽ được thu gọn lại (Compact):
> - **Header:** Bộ lọc lớp học (Select) và 5 chỉ số thống kê (Widgets) sẽ được thiết kế nhỏ gọn lại và xếp nằm ngang trên cùng.
> - **Content Grid:** Phần không gian còn lại chia làm 2 cột (hoặc 3 cột tùy màn hình):
>   - *Cột trái (Biểu đồ):* Biểu đồ xu hướng và Phân bổ trạng thái xếp chồng lên nhau.
>   - *Cột phải (Bảng dữ liệu):* Bảng "Danh sách sinh viên" và "Lịch sử điểm danh gần đây" xếp chồng lên nhau, có thanh cuộn riêng (inner scroll) để không làm dãn chiều cao tổng thể.
> Xin vui lòng xác nhận thiết kế bố cục này trước khi tiến hành code.

## Proposed Changes

### 1. Sửa lỗi màu Tooltip (Dark Mode)
- Cập nhật thư viện `recharts` Tooltip trong `analytics/page.tsx`.
- Thêm thuộc tính `itemStyle={{ color: isDark ? '#E2E8F0' : '#1E293B' }}` (hoặc tùy biến Content Tooltip) để khắc phục lỗi chữ màu đen trên nền xám đậm khi trỏ chuột vào cột/đường biểu diễn.

### 2. Tái cấu trúc Layout Trang Analytics
#### [MODIFY] `frontend/src/app/[locale]/admin/analytics/page.tsx`
- **Container gốc:** Thêm các class như `h-[calc(100vh-120px)] flex flex-col overflow-hidden` để ép khung màn hình.
- **Header Section (Lọc & Widgets):**
  - Đưa bộ lọc Lớp học và các Card thống kê (Tổng SV, Tổng buổi, Điểm danh hôm nay...) gộp chung vào 1 khu vực nhỏ gọn ở trên cùng để tiết kiệm diện tích.
  - Sử dụng layout flex/grid với kích thước chữ nhỏ hơn một chút (`text-sm`) cho các chỉ số.
- **Main Dashboard Section:**
  - Sử dụng Grid chia cột (VD: `grid-cols-12`).
  - `col-span-5` (hoặc `4`): Chứa 2 biểu đồ (Area Chart và Bar Chart) chia đôi chiều cao (`h-1/2`).
  - `col-span-7` (hoặc `8`): Chứa 2 bảng danh sách sinh viên & Lịch sử điểm danh chia đôi chiều cao. Bảng sẽ được bọc trong `div` có `overflow-y-auto` để cuộn bên trong thay vì cuộn cả trang.
- Đảm bảo tính Responsive: Trên màn hình điện thoại/tablet nhỏ, layout vẫn sẽ có thanh cuộn (vì không thể nhét hết vào 1 màn hình nhỏ), nhưng trên Desktop sẽ là "No scroll" tuyệt đối.

## Verification Plan
### Manual Verification
- Truy cập trang Analytics.
- Đảm bảo toàn trang không xuất hiện thanh cuộn dọc (scroll bar) trên màn hình máy tính thông thường (Full HD).
- Kiểm tra các bảng dữ liệu: chỉ phần thân bảng được cuộn nếu nội dung quá dài.
- Bật Dark Mode, di chuột vào biểu đồ Bar/Area, kiểm tra độ tương phản của chữ "Recent Attendance" và các giá trị khác để đảm bảo dễ đọc.
