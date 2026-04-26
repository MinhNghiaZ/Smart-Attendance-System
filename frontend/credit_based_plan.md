# Smart Attendance System: Mô Hình Đại Học Tín Chỉ (Credit-based System)

Tài liệu này vạch ra kế hoạch tái cấu trúc dữ liệu và logic nghiệp vụ để hệ thống điểm danh phù hợp với mô hình đào tạo theo tín chỉ của một trường đại học.

## 1. Yêu Cầu Nghiệp Vụ Cốt Lõi

Trong mô hình tín chỉ, **Lớp Học Phần (Course/Class)** là thực thể trung tâm, thay vì Lớp Sinh Hoạt cố định.
- Một Sinh viên có thể học nhiều Lớp Học Phần khác nhau.
- Một Lớp Học Phần có danh sách sinh viên hỗn hợp từ nhiều ngành/khóa.
- Một Lớp Học Phần do một (hoặc nhiều) Giảng viên phụ trách và có nhiều Buổi Học (Sessions).

## 2. Quy Tắc Phân Quyền Truy Cập (Role-based Access)

- **Admin (Quản trị viên):** 
  - Có toàn quyền truy cập vào *tất cả* các Lớp học phần trong trường.
  - Xem được danh sách sinh viên của lớp, chỉnh sửa dữ liệu, và xem toàn bộ lịch sử điểm danh.
- **Teacher (Giảng viên):** 
  - Chỉ nhìn thấy bảng điều khiển chứa các Lớp học phần mà họ được phân công.
  - Chỉ có quyền xem danh sách sinh viên trong lớp đó và thực hiện thao tác điểm danh.
- **Student (Sinh viên):** 
  - Chỉ nhìn thấy thời khóa biểu các Lớp học phần mà mình đã đăng ký.
  - Chỉ xem được trạng thái điểm danh của **chính bản thân mình** (ví dụ: Vắng mấy buổi, tỷ lệ chuyên cần bao nhiêu %), tuyệt đối không xem được thông tin của sinh viên khác.

## 3. Kế Hoạch Triển Khai Dữ Liệu (Mock Database)

Để thực hiện logic trên, hệ thống frontend cần mô phỏng một cơ sở dữ liệu quan hệ (Relational DB) thay vì dùng các file mảng độc lập.

### Cấu Trúc Bảng (Tables):
1. **`users`**: Base chứa thông tin đăng nhập của Admin, Teacher, Student.
2. **`courses`**: Bảng Lớp học phần (ID, Tên môn, Giảng viên phụ trách, Thời gian, Số tín chỉ).
3. **`enrollments`**: Bảng nối (Mapping) giữa Sinh Viên và Lớp học phần.
4. **`sessions`**: Bảng Buổi Học (Mỗi Lớp học phần sẽ có nhiều buổi học theo thời gian thực tế).
5. **`attendance_records`**: Bảng ghi nhận kết quả điểm danh của từng Sinh Viên trong từng Buổi Học (Present, Absent, Late).

## 4. Kế Hoạch Triển Khai Frontend Service

Xóa bỏ các file Mock cục bộ cũ và thay bằng các Service giả lập API (`src/services/...`):
- **AdminService**: `getAllCourses()`, `getCourseDetails(id)`
- **TeacherService**: `getTeacherCourses(teacherId)`, `submitAttendance(sessionId, data)`
- **StudentService**: `getStudentCourses(studentId)`, `getPersonalAttendance(studentId, courseId)`

## 5. Kế Hoạch Giao Diện Tiếp Theo

1. Xây dựng **Mock Database Engine** để cung cấp data thô.
2. Xây dựng **Course Management Page** (Cho Admin) sử dụng Data Table.
3. Xây dựng **Course Detail Page** hiển thị ma trận điểm danh (Dọc là Sinh viên, Ngang là các ngày học).
4. Xây dựng trang **Điểm danh (Take Attendance)** cho Teacher (Hỗ trợ nút tick nhanh Present/Absent).
5. Xây dựng màn hình **Personal Tracker** cho Student bằng đồ thị tròn (Pie Chart) thể hiện tỷ lệ nghỉ học.
