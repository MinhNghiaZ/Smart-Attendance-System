# 📋 BÁO CÁO CÔNG VIỆC & NHẬT KÝ THAY ĐỔI (CHANGELOG)
**Ngày thực hiện:** 20/08/2026  
**Dự án:** Smart Attendance System (Hệ thống Điểm danh Thông minh)  
**Trạng thái hệ thống:** Đã kết nối Full-Stack (Backend NestJS + Frontend Next.js), toàn bộ Mock Data đã được thay thế bằng Real API, 100% Unit Tests & Build passed.

---

## 🚀 I. TỔNG QUAN CÔNG VIỆC HOÀN THÀNH

Trong phiên làm việc này, toàn bộ các hạng mục thiếu sót giữa Backend và Frontend đã được xử lý triệt để:
1. **Thay thế 100% Mock Data** trong toàn bộ hệ thống Admin & Giảng viên bằng các React Query Hooks kết nối trực tiếp đến Backend.
2. **Xây dựng mới các màn hình / Modal còn thiếu** (Quản lý mạng IP Whitelist, Wizard Tạo lớp 4 bước, Xếp lịch học, Ghi danh & Hủy ghi danh sinh viên).
3. **Khắc phục các lỗi Logic Backend quan trọng** (Lỗi bế tắc khi xóa lớp/lịch học, lỗi lệch múi giờ UTC+7 làm ẩn ca học của sinh viên, lỗi đảo ngược thứ tự buổi học).
4. **Nâng cấp trải nghiệm người dùng (UX) & Đa ngôn ngữ (i18n)** (Giao diện chọn buổi học dạng Dropdown Popover, chuyển đổi toàn bộ `alert()` sang Toast notification, bổ sung đầy đủ bộ từ khóa Tiếng Việt / Tiếng Anh).

---

## 🛠️ II. CHI TIẾT CÁC THAY ĐỔI THEO TỪNG MÔ-ĐUN

### 1. Mô-đun Quản lý Mạng & IP Campus (`/admin/network`)
- **UI mới:** Xây dựng trang `/admin/network` hiển thị danh sách dải mạng hợp lệ.
- **Tính năng:**
  - `AddNetworkModal`: Thêm mới dải IP/CIDR trường (`POST /networks`).
  - Nút Xóa dải mạng (`DELETE /networks/:id`) kèm `ConfirmModal`.
  - Kết nối hook `useNetworks` với phân trang và tìm kiếm thời gian thực.

### 2. Mô-đun Môn học & Học kỳ (`/admin/subjects`)
- **Môn học:** Kết nối `useSubjects()`, `AddSubjectModal` (`POST /subjects`), `EditSubjectModal` (`PATCH /subjects/:id`), Xóa môn học (`DELETE /subjects/:id`).
- **Học kỳ:** Kết nối `useSemesters()`, `AddSemesterModal` (`POST /semesters`), `EditSemesterModal` (`PATCH /semesters/:id`), Xóa học kỳ (`DELETE /semesters/:id`).
- **Logic tự động:** Học kỳ hết hạn (`now > semesterEndDate`) tự động chuyển trạng thái `finished`/`closed` mà không còn bị gắn nhãn đang hoạt động sai lệch.

### 3. Mô-đun Phòng học & GPS (`/admin/rooms`)
- Kết nối hook `useRooms()`, hiển thị danh sách phòng học và thông số Geofencing.
- `AddRoomModal`: Thêm phòng học kèm tọa độ Vĩ độ (Latitude), Kinh độ (Longitude), Bán kính điểm danh (Radius).
- Xóa phòng học an toàn với xác nhận (`DELETE /rooms/:id`).

### 4. Mô-đun Quản lý Lớp học phần (`/admin/classes` & `/admin/classes/[id]`)
- **Khởi tạo lớp học (`/admin/setup-class`):** Xây dựng Wizard 4 bước hoàn chỉnh (Chọn môn học ➡️ Thông tin giảng viên/học kỳ ➡️ Xếp lịch học hàng tuần ➡️ Xác nhận tạo và tự động sinh toàn bộ ca học).
- **Thêm nhanh lớp học:** Tạo `AddClassSectionModal` ngay tại trang danh sách lớp.
- **Xếp lịch học & Quản lý lịch học (`ManageSchedulesModal`):**
  - Xem danh sách các khung giờ lặp lại hàng tuần của lớp.
  - Nút **Sinh ca học** (`POST /section-schedules/:id/generate-sessions`).
  - Nút **Xóa lịch học** (`DELETE /section-schedules/:id`).
- **Ghi danh & Hủy ghi danh sinh viên:**
  - `EnrollStudentsModal`: Tìm kiếm sinh viên theo tên/MSSV và chọn hàng loạt (Batch enroll) vào lớp (`POST /class-sections/:id/enrollments`).
  - Nút **Hủy ghi danh (Unenroll)**: Tích hợp trực tiếp tại cột Thao tác trên bảng `AttendanceTable` kèm hộp thoại xác nhận an toàn (`DELETE /class-sections/:id/enrollments/:studentId`).
- **Xóa lớp học phần:** Nút `Delete Class` gọi `DELETE /class-sections/:id`, hiển thị Toast thông báo và tự động điều hướng.
- **Bộ chọn ngày học thông minh (`SessionsList.tsx`):**
  - Thiết kế lại dưới dạng **Dropdown Popover**: bấm vào hiển thị toàn bộ danh sách các ca học trong kỳ kèm thông tin ngày, thứ, khung giờ, phòng học, thống kê có mặt/vắng và nhãn **"Hôm nay"**.
  - Sửa lỗi hiển thị `NaN%` khi lớp chưa có sinh viên điểm danh.

### 5. Mô-đun Giảng viên & Khiếu nại (`/lecturer/disputes` & `/lecturer/classes/[id]`)
- **Khiếu nại (`/lecturer/disputes`):** Đã bỏ hoàn toàn mock data, kết nối `useDisputes()`, `useResolveDispute()` cho phép Giảng viên Duyệt (Approved) hoặc Từ chối (Rejected) khiếu nại của sinh viên.
- **Chi tiết lớp học của Giảng viên:** Kết nối `useClassDetails()`, `useClassSessions()`, `useSessionAttendance()`, và `useBatchOverrideAttendance()` để điểm danh thủ công tại lớp.

### 6. Mô-đun Sinh viên Mobile (`/student/dashboard`)
- **Sửa lỗi lệch múi giờ:** Đồng bộ cách tính ngày hôm nay theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`, UTC+7) giúp sinh viên thấy ngay lịch học trong ngày khi đăng nhập bằng điện thoại.
- **Bổ sung đa ngôn ngữ:** Thêm đầy đủ key dịch cho phần tổng quan chuyên cần (`Student.present`, `Student.late`, `Student.absent`, `Student.excused`, `Student.overallAttendanceRate`, `Student.enrolledClasses`, `Student.atRiskCourses`).

---

## ⚙️ III. CÁC CẢI TIẾN LOGIC BACKEND (NESTJS)

| File | Nội dung thay đổi | Mục đích |
|---|---|---|
| `backend/src/section-schedules/section-schedules.service.ts` | Thay đổi điều kiện kiểm tra trong `deleteSchedule`: Chỉ chặn khi `attendance.count > 0` thay vì chặn `classSession.count > 0`. | Cho phép xóa lịch học và cascade dọn sạch các ca học trống vừa sinh ra mà không bị lỗi bế tắc (deadlock). |
| `backend/src/class-sections/class-sections.service.ts` | Thay đổi điều kiện kiểm tra trong `deleteSection`: Chỉ chặn khi `attendance.count > 0`. | Cho phép xóa lớp học phần mới tạo và dọn sạch các ca học trống liên quan. |
| `backend/src/class-sections/class-sections.service.ts` | Đổi `orderBy` trong `getSectionSessions` thành `{ sessionDate: 'asc' }`. | Danh sách ca học được sắp xếp theo đúng dòng thời gian (Buổi 1 là ngày bắt đầu kỳ học, Buổi cuối là kết thúc kỳ học). |
| `backend/src/attendance/attendance.service.ts` | Cập nhật `getTodaySessions` tính toán `todayStart` và `todayEnd` theo múi giờ `UTC+7`. | Sinh viên ở Việt Nam truy cập vào ban đêm/sáng sớm vẫn lấy đúng ca học của ngày hôm nay. |
| `backend/src/dashboard/dashboard.service.ts` | Cập nhật `todayRange()` tính theo múi giờ `UTC+7`. | Thống kê Dashboard Admin/Lecturer chuẩn xác theo ngày thực tế ở Việt Nam. |
| `backend/src/.../*.spec.ts` | Cập nhật toàn bộ Mock và Unit Tests tương ứng. | Đảm bảo 100% test suites vượt qua kiểm thử. |

---

## 🌐 IV. HƯỚNG DẪN TRUY CẬP TỪ ĐIỆN THOẠI CÙNG MẠNG WI-FI

1. **Địa chỉ IP máy chủ:** `192.168.1.40`
2. **Đường dẫn truy cập:**
   - Trang Đăng nhập: `http://192.168.1.40:3000/login`
   - Sinh viên: `http://192.168.1.40:3000/student/dashboard`
   - Quản trị viên: `http://192.168.1.40:3000/admin/classes`
3. **Cấu hình mở Camera trên Chrome Mobile (HTTP IP):**
   - Truy cập `chrome://flags/#unsafely-treat-insecure-origin-as-secure` trên điện thoại.
   - Nhập `http://192.168.1.40:3000` ➡️ Chọn **Enabled** ➡️ Bấm **Relaunch**.

---

## ✅ V. TRẠNG THÁI KIỂM THỬ VÀ XÁC MINH
- **Frontend Build:** `npm run build` ➡️ **Exit code 0** (Không có lỗi TypeScript, ESLint hay i18n).
- **Backend Unit Tests:** `npx jest` ➡️ **27/27 Test Suites PASS** (254 tests passed).
