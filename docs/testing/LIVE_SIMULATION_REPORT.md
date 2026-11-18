> Cập nhật 2026-11-18: Kiểm tra kính râm đã được gỡ khỏi hệ thống. Các mô tả/kết quả về kính râm bên dưới là dữ liệu lịch sử, không còn là yêu cầu hoặc hành vi hiện tại.

# Báo Cáo Kiểm Thử Thực Tế Quy Mô Lớn (600 Khuôn Mặt Độc Lập / 600 Tài Khoản / 4 Lớp Học Phần)

> **Tóm tắt thực thi (Zero Shortcuts — 100% Full AI):** Đã tải **1.098 ảnh chân dung người thật khác nhau** từ tập dữ liệu công khai (`CelebA` + `RandomUser`), khởi tạo trực tiếp **4 môn/lớp học phần (`CS_SIM_2026_01` .. `CS_SIM_2026_04`)** đang diễn ra (Phòng `B4-201`, Giảng viên `Nguyễn Văn An` / `lec_nguyen`), tạo **600 tài khoản sinh viên (`sim_stu_0001` .. `sim_stu_0600`)**, đăng ký sinh trắc học độc lập **600/600 khuôn mặt khác nhau** qua `POST /biometrics/register` và thực thi đợt điểm danh **100% Full AI (`faceValidationEnabled = true` xuyên suốt)** cho toàn bộ **600 sinh viên** trong tổng chu trình **6 phút 56.0 giây (`416.01s`)** (kèm `22.37s` tải bộ ảnh mẫu).

---

## 1. Kết Quả Kiểm Duyệt Đăng Ký Khuôn Mặt (`POST /biometrics/register`)

Toàn bộ ảnh khuôn mặt được lấy từ dataset công khai trên Internet (`CelebA`, `RandomUser`, `prajnasb/observations`) và gửi trực tiếp qua pipeline `Backend -> FastAPI AI Service (InsightFace + MiniFASNetV2 + MobileNetV2 Mask Detector + Sunglasses Occlusion Detector)`:

| Loại ảnh tải lên khi đăng ký | Số lượt gọi HTTP | Kết quả duyệt | Mã HTTP & Error Code | Điểm số AI thực tế (`score`) | Giải thích cơ chế |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Ảnh đeo khẩu trang (`mask_000.jpg` .. `mask_120.jpg`)** | `6` mẫu kiểm thử trực tiếp (`+3` từ tập thô) | ❌ **TỪ CHỐI** | `400 Bad Request` (`MASK_DETECTED`) | `maskScore = 0.9996 – 1.0000` (Ngưỡng chặn: `>= 0.80`) | `BiometricsService.registerFace` áp dụng **Hard Check**: chặn tuyệt đối việc đăng ký khuôn mặt mẫu nếu phát hiện đeo khẩu trang. |
| **Ảnh đeo mắt kính đen (`celeba_0003.jpg`, `ru_men_005.jpg`...)** | `4` mẫu kiểm thử trực tiếp (`+62` từ tập thô) | ❌ **TỪ CHỐI** | `400 Bad Request` (`SUNGLASSES_DETECTED`) | `sunglassesScore = 0.8002 – 1.0000` (Ngưỡng chặn: `>= 0.65`) | `occlusion_engine.py` & `BiometricsService.registerFace` chặn ngay khi vùng mắt bị che khuất bởi kính râm/kính đen. |
| **Ảnh không đạt Liveness / Đa khuôn mặt trong tập dataset thô** | `70` (`55` Spoof + `15` Multi-face) | ❌ **TỪ CHỐI TỰ ĐỘNG** | `400` / `403` (`LIVENESS_FAILED` / `MULTIPLE_FACES_DETECTED`) | `realScore < 0.50` hoặc `faces > 1` | AI tự động lọc bỏ các ảnh chụp nghiêng/mờ hoặc có nhiều người trong tập `CelebA` trước khi cho phép đăng ký. |
| **600 Ảnh khuôn mặt trần độc lập (`sim_stu_0001` .. `sim_stu_0600`)** | **`600 / 600` SV độc lập** | ✅ **ĐƯỢC DUYỆT** | `200 OK` (`BIOMETRIC_REGISTER`) | `livenessScore = 0.7220 – 1.0000`, `maskScore <= 0.017` | **600 file ảnh gốc riêng biệt** được mã hóa **AES-256-GCM** lưu xuống ổ đĩa; **600 vector `512-d` riêng biệt** được biến đổi qua ma trận trực giao bí mật (`OrthogonalTransformService`) và lưu vào `pgvector`. |

---

## 2. Kết Quả Điểm Danh Hỗn Hợp 100% Full AI Trên 600 Sinh Viên (`4 Lớp x 150 SV`)

Mỗi lớp học phần (`CS_SIM_2026_01` đến `CS_SIM_2026_04`) gồm đúng **150 sinh viên** (`600` sinh viên tổng cộng). Cờ `faceValidationEnabled = true`, `gpsValidationEnabled = true`, `networkValidationEnabled = true` được bật **100% xuyên suốt toàn bộ các đợt điểm danh**:

| Trạng thái / Kịch bản điểm danh | Số lượng (4 lớp) | Số lượng / 1 lớp | File ảnh `.enc` độc lập | Badge hiển thị trên UI (`vi` / `en`) | Ghi chú tự động (`attendance.note`) |
| :--- | :---: | :---: | :---: | :---: | :--- |
| 🟢 **Điểm danh đúng giờ (On-time Full AI)** | **284 SV** | `71 SV` | `284` file `.enc` riêng | `AI` | Khớp khuôn mặt AI độc lập (`similarity >= 65%`), đúng GPS phòng `B4-201` |
| 🟡 **Điểm danh đi trễ (Late `+20m` Full AI)** | **120 SV** | `30 SV` | `120` file `.enc` riêng | `Trễ +20p` / `Late +20m` | `[AUTO] LATE (+20m)` — Khớp khuôn mặt AI độc lập |
| 🔴 **Vắng mặt không điểm danh (Absent)** | **80 SV** | `20 SV` | *(Không gửi ảnh)* | `Thủ công` / `Manual` | Vắng mặt không điểm danh trong ca học |
| 🔵 **Nghỉ có phép (Excused)** | **16 SV** | `4 SV` | *(Không gửi ảnh)* | `Thủ công` / `Manual` | Sinh viên có đơn xin nghỉ phép hợp lệ |
| 😷 **Lỗi điểm danh: Đeo khẩu trang** | **16 SV** | `4 SV` | `16` file `.enc` riêng | `Đeo khẩu trang` / `Mask detected` | `[AUTO] MASK_DETECTED` (`mask_score = 0.9917 - 1.0000`) |
| 🕶️ **Lỗi điểm danh: Đeo mắt kính đen** | **20 SV** | `5 SV` | `20` file `.enc` riêng | `Đeo mắt kính` / `Sunglasses detected` | `[AUTO] SUNGLASSES_DETECTED` (`sunglasses_score = 0.80 - 1.00`) |
| 👤 **Lỗi điểm danh: Sai khuôn mặt (Người khác điểm danh hộ)** | **20 SV** | `5 SV` | `20` file `.enc` riêng | `Sai khuôn mặt` / `Face mismatch` | `[AUTO] LOW_SIMILARITY (similarity < 0.65)` |
| 📍 **Lỗi điểm danh: Sai vị trí GPS (`1.9km` ngoài phòng)** | **24 SV** | `6 SV` | `24` file `.enc` riêng | `Sai vị trí GPS` / `Out of GPS range` | `[AUTO] OUT_OF_RANGE` (PostGIS `ST_DWithin` ngoài bán kính `50m`) |
| 🌐 **Lỗi điểm danh: Sai mạng Wi-Fi / IP ngoài trường** | **20 SV** | `5 SV` | `20` file `.enc` riêng | `Sai mạng Wi-Fi/IP` / `Invalid Wi-Fi/IP` | `[AUTO] IP_NOT_ALLOWED` (IP `203.113.152.x` ngoài dải `10.0.0.0/8`) |
| **TỔNG CỘNG** | **600 SV** | **150 SV / lớp** | **`504 / 504` file `.enc` độc lập** | **Song ngữ `vi` / `en`** | **600/600 khuôn mặt độc lập — Không dùng bất kỳ bước tắt nào** |

---

## 3. Thống Kê Thời Gian & Độ Trễ Toàn Chu Trình (`End-to-End Lifecycle Timings`)

Tổng cộng hệ thống đã xử lý **1.294 lượt suy luận AI thực tế** (`746` lượt qua AI khi đăng ký khuôn mặt + `548` lượt gửi điểm danh qua hàng đợi BullMQ & AI Service):

| Giai đoạn (`Phase`) | Mô tả công việc thực thi | Số lượng tác vụ | Thời gian hoàn tất | Độ trễ trung bình / Phân vị (`p50` / `p95` / `p99`) | Thông lượng (`Throughput`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Bước chuẩn bị Dataset** | Tải `1.098` ảnh chân dung (`CelebA` + `RandomUser`) + `17` ảnh khẩu trang | `1.115` files | **`22.37s`** | — | `49.8 files/s` |
| **Phase 0 — Load Dataset** | Đọc bộ ảnh ứng viên từ ổ cứng vào bộ nhớ đệm | `1.118` files | **`0.54s`** (`540ms`) | — | `2,070 files/s` |
| **Phase 1 — DB & Session Provisioning** | Khởi tạo 4 môn học, 4 lớp học phần, 4 ca học `ongoing`, 600 tài khoản & 600 enrollments | `600` SV / `4` lớp | **`1.10s`** (`1,098ms`) | — | `546 rows/s` |
| **Phase 2 — Authentication (`POST /auth/login`)** | Đăng nhập lấy JWT `HttpOnly` cookie cho `600` SV + `1` GV + `1` Admin (`bcrypt` verify) | `602` logins | **`8.95s`** (`8,952ms`) | `avg = 565ms` \| `p50 = 576ms` \| `p95 = 604ms` \| `p99 = 701ms` | **`67.2 logins/s`** |
| **Phase 3 — Biometric Registration (`POST /biometrics/register`)** | Kiểm thử cổng chặn Khẩu trang/Kính đen + Đăng ký thành công **600 khuôn mặt khác nhau** (AI Liveness + ArcFace 512-d + AES-256-GCM + `pgvector`) | **`746` lượt gọi AI** (`600` thành công + `146` ảnh lỗi bị AI chặn) | **`3m 53.7s`** (`233.69s`) | `avg = 2,464ms` \| `p50 = 2,495ms` \| `p95 = 2,701ms` \| `p99 = 2,883ms` | **`3.19 AI faces/s`** (CPU) |
| **Phase 4A — Đợt điểm danh Đúng giờ (`present`)** | `284` SV gửi ảnh khuôn mặt riêng qua `POST /attendance/check-in` -> BullMQ -> AI Service -> `pgvector <=>` | `284` lượt Full AI | **`1m 35.7s`** (`95.69s`) | HTTP Queue (`202`): `p50 = 66ms`, `p95 = 135ms` | **`2.97 AI check-ins/s`** |
| **Phase 4B — Đợt điểm danh Đi trễ (`late +20m`)** | `120` SV gửi ảnh khuôn mặt riêng sau giờ vào lớp 20 phút -> BullMQ -> AI Service -> `pgvector <=>` | `120` lượt Full AI | **`43.26s`** (`43,263ms`) | HTTP Queue (`202`): `p50 = 66ms`, `p95 = 135ms` | **`2.77 AI check-ins/s`** |
| **Phase 4C — Đợt điểm danh Lỗi Sinh trắc & Bảo mật** | `20` Sai mặt + `16` Khẩu trang + `20` Kính đen + `24` Sai GPS + `20` Sai IP (`144` jobs qua BullMQ) | `144` lượt kiểm tra | **`32.54s`** (`32,543ms`) | HTTP Queue (`202`): `p50 = 66ms`, `p95 = 135ms` | **`4.42 jobs/s`** |
| **Phase 5 — Chốt sổ Vắng mặt & Có phép** | Giảng viên gọi `PATCH /attendance/sessions/:id/records` cho `80` Vắng + `16` Có phép trên 4 lớp | `96` bản ghi (`4` batch) | **`0.24s`** (`235ms`) | `58.7ms / lớp` | **`408 records/s`** |
| **TỔNG THỜI GIAN CHU TRÌNH CHẠY (`Phase 0 -> Phase 5`)** | **Toàn bộ chu trình 600 tài khoản (Đăng nhập + Đăng ký 600 mặt + Điểm danh 600 SV)** | **`1.952` HTTP requests** | **`6 phút 56.0 giây` (`416.01s`)** *(+`22.37s` tải ảnh = **`7 phút 18.4 giây`**)* | HTTP Check-in Ingestion `p99 = 143ms` | **100% (`0` lỗi 5xx)** |

---

## 4. Hình Ảnh Thực Tế Trên Giao Diện Quản Trị Viên (Admin)

### 4.1. Admin Dashboard (`/admin/dashboard`)
Hiển thị trực quan `620` sinh viên, tỷ lệ chuyên cần `82%`, và `4` ca học đang diễn ra (`CS_SIM_2026_01..04`) với sĩ số điểm danh thực tế `101/150 (67%)`:

![Admin Dashboard](./images/sim_admin_dashboard.png)

### 4.2. Danh Sách Lớp Học Phần (`/admin/classes`)
Hiển thị đầy đủ 4 lớp học phần mô phỏng (`CS_SIM_2026_01` đến `CS_SIM_2026_04`, mỗi lớp 150 SV):

![Admin Classes](./images/sim_admin_classes.png)

### 4.3. Chi Tiết Lớp Học Phần Admin (`/admin/classes/[id]`)
Hiển thị thống kê `Có mặt 71 (47%)`, `Đi trễ 30 (20%)`, `Vắng mặt 20 (13%)`, kèm badge lý do trực tiếp trên từng dòng (`Trễ +20p`, `Đeo khẩu trang`, `Đeo mắt kính`, `Sai khuôn mặt`, `Sai vị trí GPS`, `Sai mạng Wi-Fi/IP`):

![Admin Class Detail](./images/sim_admin_class_detail.png)

### 4.4. Nhật Ký Hoạt Động Hệ Thống (`/admin/logs`)
Ghi nhận đầy đủ toàn bộ bản ghi audit log của đợt đăng ký 600 khuôn mặt và điểm danh 600 sinh viên:

![Admin Activity Logs](./images/sim_admin_logs.png)

---

## 5. Hình Ảnh Thực Tế Trên Giao Diện Giảng Viên (Lecturer)

### 5.1. Lecturer Dashboard (`/lecturer/dashboard`)
Hiển thị tổng quan giảng dạy của giảng viên `Nguyễn Văn An` (`lec_nguyen`) với `611` sinh viên và `4` ca dạy hôm nay (`CS_SIM_2026_01..04` — `101/150 SV`):

![Lecturer Dashboard](./images/sim_lecturer_dashboard.png)

### 5.2. Chi Tiết Điểm Danh Lớp `CS_SIM_2026_01` — Tab `Tất cả (150 SV)`
Hiển thị trạng thái kết nối `LIVE` (SSE), 5 bộ lọc trạng thái (`Tất cả 150`, `Có mặt 71`, `Đi trễ 30`, `Vắng 20`, `Có phép 4`, `Lỗi điểm danh 25`), nút xem `[Ảnh]` AI (với **504 file ảnh khuôn mặt `.enc` hoàn toàn khác nhau**) và badge lý do:

![Lecturer Class All](./images/sim_lecturer_class_all.png)

### 5.3. Chi Tiết Điểm Danh Lớp `CS_SIM_2026_01` — Tab `Đi trễ (30 SV)`
Hiển thị 30 sinh viên điểm danh trễ kèm badge `Trễ +20p` và nút xem `[Ảnh]` chụp khuôn mặt:

![Lecturer Class Late](./images/sim_lecturer_class_late.png)

### 5.4. Chi Tiết Điểm Danh Lớp `CS_SIM_2026_01` — Tab `Vắng (20 SV)`
Hiển thị 20 sinh viên vắng mặt trong ca học:

![Lecturer Class Absent](./images/sim_lecturer_class_absent.png)

### 5.5. Chi Tiết Điểm Danh Lớp `CS_SIM_2026_01` — Tab `Lỗi điểm danh (25 SV)`
Hiển thị trực tiếp các badge lý do bị từ chối điểm danh ngay trên từng dòng sinh viên (`Đeo khẩu trang`, `Đeo mắt kính`, `Sai khuôn mặt`, `Sai vị trí GPS`, `Sai mạng Wi-Fi/IP`):

![Lecturer Class Failed](./images/sim_lecturer_class_failed.png)
