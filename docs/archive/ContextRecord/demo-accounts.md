> **[ARCHIVED / LƯU TRỮ LỊCH SỬ]:** This file is a historical development record superseded by [`docs/DEPLOYMENT.md`](../../DEPLOYMENT.md) and [`docs/vi/DEPLOYMENT.md`](../../vi/DEPLOYMENT.md). Do not rely on this file for current production configuration.

# Danh Sách Tài Khoản & Mật Khẩu Hệ Thống (Demo Accounts)

> **Tài liệu:** Tổng hợp toàn bộ tài khoản đăng nhập kiểm thử (Seed Data)  
> **Vị trí file:** `ContextRecord/demo-accounts.md`  
> **Mật khẩu dùng chung cho TẤT CẢ tài khoản:** `SeedPass@2025`  
> **Trang đăng nhập:** [http://localhost:3000/login](http://localhost:3000/login)

---

## 🔑 1. Tài Khoản Thường Dùng Nhất (Khuyên Dùng Để Test Nhanh)

| Vai trò (Role) | Tên đăng nhập (Username) | Mật khẩu (Password) | Họ và tên | Chức năng chính |
|---|---|---|---|---|
| 👑 **Quản trị viên** | `admin` | `SeedPass@2025` | System Administrator | Quản lý toàn trường, lớp học, GPS phòng, dải IP Wi-Fi |
| 👨‍🏫 **Giảng viên** | `lec_nguyen` | `SeedPass@2025` | Nguyễn Văn An | Xem thời khóa biểu, mở ca học, xem điểm danh realtime |
| 🎓 **Sinh viên (Của bạn)** | `stu_minhnghia` | `SeedPass@2025` | Minh Nghĩa | Đăng ký khuôn mặt, test điểm danh camera & GPS |
| 🎓 **Sinh viên mẫu** | `stu_2211001` | `SeedPass@2025` | Phạm Văn Hùng | Sinh viên trong danh sách lớp mẫu |

---

## 👑 2. Phân Hệ Quản Trị Viên (Admin)

* **Trang chuyển hướng:** `/admin/dashboard`

| Username | Password | Email | Ghi chú |
|---|---|---|---|
| `admin` | `SeedPass@2025` | `admin@eiu.edu.vn` | Toàn quyền cấu hình phòng học, môn học, phân quyền user |

---

## 👨‍🏫 3. Phân Hệ Giảng Viên (Lecturers)

* **Trang chuyển hướng:** `/lecturer/dashboard`
* Mọi giảng viên đều có lịch dạy và danh sách lớp học mẫu được nạp sẵn.

| Username | Password | Họ và tên | Khoa phụ trách | Email |
|---|---|---|---|---|
| `lec_nguyen` | `SeedPass@2025` | **Nguyễn Văn An** | Khoa Khoa học Máy tính (CS) | `an.nguyen@eiu.edu.vn` |
| `lec_tran` | `SeedPass@2025` | **Trần Thị Bích** | Khoa Khoa học Máy tính (CS) | `bich.tran@eiu.edu.vn` |
| `lec_le` | `SeedPass@2025` | **Lê Minh Đức** | Khoa Toán ứng dụng (Math) | `duc.le@eiu.edu.vn` |

---

## 🎓 4. Phân Hệ Sinh Viên (Students)

* **Trang chuyển hướng:** `/student/dashboard`
* Dùng để test giao diện điện thoại di động (PWA), đăng ký khuôn mặt (`/student/face-register`), và thực hiện điểm danh ca học.

| Username | Password | Họ và tên | Email sinh viên |
|---|---|---|---|
| `stu_minhnghia` | `SeedPass@2025` | **Minh Nghĩa** | `<redacted-demo-email>` |
| `stu_2211001` | `SeedPass@2025` | **Phạm Văn Hùng** | `hung.pham@student.eiu.edu.vn` |
| `stu_2211002` | `SeedPass@2025` | **Nguyễn Thị Lan** | `lan.nguyen@student.eiu.edu.vn` |
| `stu_2211003` | `SeedPass@2025` | **Trần Văn Minh** | `minh.tran@student.eiu.edu.vn` |
| `stu_2211004` | `SeedPass@2025` | **Lê Thị Nga** | `nga.le@student.eiu.edu.vn` |
| `stu_2211005` | `SeedPass@2025` | **Võ Văn Phúc** | `phuc.vo@student.eiu.edu.vn` |
| `stu_2211006` | `SeedPass@2025` | **Đặng Thị Quỳnh** | `quynh.dang@student.eiu.edu.vn` |
| `stu_2211007` | `SeedPass@2025` | **Bùi Văn Sơn** | `son.bui@student.eiu.edu.vn` |
| `stu_2211008` | `SeedPass@2025` | **Hoàng Thị Tú** | `tu.hoang@student.eiu.edu.vn` |

---

## 🗄️ 5. Thông Tin Đăng Nhập Hạ Tầng (Database & Redis)

Dành cho khi kết nối DBeaver, TablePlus, pgAdmin hoặc kiểm tra Docker:

| Dịch vụ | Host | Port | Username | Password | Database |
|---|---|:---:|---|---|---|
| **PostgreSQL 18** | `localhost` | `5432` | `admin` | `123456` | `smart_attendance_db` |
| **Redis 7** | `localhost` | `6379` | *(default)* | `dev_redis_password` | DB 0 |
