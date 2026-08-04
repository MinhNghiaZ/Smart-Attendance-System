# 📱 Cấu trúc Màn hình & Định tuyến (Screens & Routing Plan)

Dựa trên yêu cầu giao diện (Mẫu Adminator cho PC và UI Mockup cho Mobile), hệ thống màn hình trong thư mục `src/app` của Next.js (App Router) sẽ được thiết lập theo cấu trúc sau. Chúng ta sử dụng **Route Groups** (thư mục có dấu ngoặc đơn `()`) để dùng chung Layout mà không làm thay đổi URL.

## 1. Màn hình Xác thực (Public)
- **`/login`**: Màn hình đăng nhập chung (Chỉ dùng 1 nút Google SSO). Sau khi đăng nhập, hệ thống tự động điều hướng.
- **`/onboarding`**: Màn hình "Hoàn thiện hồ sơ". Xuất hiện duy nhất 1 lần khi người dùng đăng nhập bằng Google lần đầu. Bắt buộc nhập Mã số sinh viên (MSSV) để liên kết với danh sách lớp.
- **`/unauthorized`**: Màn hình báo lỗi không có quyền truy cập.

---

## 2. 👨‍🎓 Giao diện Sinh viên (Student)
> **UI/UX:** Tối ưu hóa hoàn toàn cho màn hình dọc (Mobile-first). Làm theo ảnh mockup tại `c:\Users\Maytinh\Desktop\Smart-Attendance-System\frontend\plans\Screen_Plan\c50264be-398f-41f8-9840-62069211edbc.png`.

**Route Group: `(student)`** (Sử dụng chung Bottom Navigation Bar hoặc Mobile Header)
- **`/student/dashboard`**: Màn hình chính. Hiển thị danh sách các buổi học (`class_session`) trong ngày hôm nay. Nút "Điểm danh ngay" nổi bật.
- **`/student/face-register`**: Màn hình xuất hiện duy nhất 1 lần nếu `face_embedding` của sinh viên bị trống. Ép buộc chụp ảnh lưu hồ sơ.
- **`/student/checkin/[session_id]`**: Màn hình thao tác điểm danh 2 lớp.
  - Xử lý ngầm lấy GPS.
  - Hiển thị khung Camera tỉ lệ 1:1.
  - Nút "Chụp và Xác nhận".
- **`/student/history`**: Màn hình xem lại lịch sử các buổi đã học và trạng thái (Present/Absent).

---

## 3. 👨‍🏫 Giao diện Giáo viên (Lecturer)
> **UI/UX:** Giao diện PC rộng rãi, sử dụng bộ component của Adminator (Sidebar bên trái, Header trên cùng).

**Route Group: `(lecturer)`**
- **`/lecturer/dashboard`**: Thống kê số lượng lớp đang dạy, lịch dạy hôm nay.
- **`/lecturer/classes`**: Danh sách tất cả các lớp học phần (`class_section`) được phân công.
- **`/lecturer/classes/[section_id]`**: Chi tiết một lớp học, danh sách sinh viên của lớp (`enrollment`).
- **`/lecturer/sessions/[session_id]`**: Giao diện **Điểm danh thủ công (Manual Attendance)** cho một buổi học cụ thể. Hiển thị danh sách sinh viên dưới dạng Table, Giáo viên có thể tick chọn Present/Absent/Late cho từng người.

---

## 4. 👨‍💻 Giao diện Quản trị viên (Admin)
> **UI/UX:** Giao diện PC (Adminator Theme) với đầy đủ bảng biểu và biểu đồ phân tích.

**Route Group: `(admin)`**
- **`/admin/dashboard`**: Bảng điều khiển trung tâm. Tích hợp Recharts hiển thị tỷ lệ chuyên cần của toàn trường theo thời gian thực.
- **`/admin/users`**: Quản lý (Thêm/Sửa/Xóa) Sinh viên và Giáo viên.
- **`/admin/rooms`**: Quản lý danh sách phòng học. Nơi cấu hình tọa độ (Latitude, Longitude) và bán kính (Radius).
- **`/admin/subjects`**: Quản lý danh sách môn học và học kỳ.
- **`/admin/classes`**: Quản lý mở lớp học phần (`class_section`) và thiết lập lịch học định kỳ (`section_schedule`).

---

## 💡 Phương pháp Triển khai (Implementation)
Với cấu trúc này, khi chúng ta bắt đầu code, bộ khung thư mục trong `src/app` sẽ được tối ưu lại như sau để giữ đúng URL (`/student/...`, `/admin/...`) mà vẫn phân tách được Layout:

```text
src/
├── middleware.ts              # Xử lý RBAC, phân quyền và chặn Route
├── app/
│   ├── (mobile)/              # Nhóm giao diện Mobile
│   │   └── student/
│   │       ├── layout.tsx         # Bottom Tab Bar Layout
│   │       ├── dashboard/page.tsx # URL: /student/dashboard
│   │       ├── face-register/page.tsx
│   │       └── checkin/[session_id]/page.tsx
│   ├── (desktop)/             # Nhóm giao diện PC
│   │   ├── admin/
│   │   │   ├── layout.tsx         # Adminator Sidebar Layout
│   │   │   └── dashboard/page.tsx # URL: /admin/dashboard
│   │   └── lecturer/
│   │       ├── layout.tsx         # Adminator Sidebar (Ít menu hơn)
│   │       └── dashboard/page.tsx # URL: /lecturer/dashboard
│   ├── api/                   # Next.js API Routes (Backend logic)
│   │   ├── auth/route.ts          # Xử lý Login, set JWT HttpOnly Cookie
│   │   ├── attendance/route.ts    # Nhận Multipart/form-data (Ảnh + GPS)
│   │   └── students/route.ts      # Xử lý face-register
│   ├── login/page.tsx             # URL: /login
│   ├── onboarding/page.tsx        # URL: /onboarding (Nhập MSSV)
│   └── unauthorized/page.tsx      # URL: /unauthorized
```
