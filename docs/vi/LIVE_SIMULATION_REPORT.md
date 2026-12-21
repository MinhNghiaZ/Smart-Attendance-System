> 🌐 Ngôn ngữ: [English](../testing/LIVE_SIMULATION_REPORT.md) | **Tiếng Việt**

# Báo Cáo Kiểm Thử Thực Tế Quy Mô Lớn (600 Khuôn Mặt Độc Lập / 4 Lớp Học Phần)

> **Cập nhật 2026-12-10:** Báo cáo đã được chạy lại toàn bộ trên Docker stack mới nhất đã tối ưu hóa AI Service (`allowed_modules=["detection", "recognition"]` loại bỏ 3 model thừa của `buffalo_l` + `run_in_threadpool` không khóa event loop, giữ **Adaptive Soft GPS Warning**, ngưỡng khẩu trang `>= 0.95`, ngưỡng liveness `>= 0.45`, `FACE_TOO_CLOSE >= 0.85`, và đã gỡ bỏ hoàn toàn module kiểm tra kính râm).

**Tóm tắt thực thi (Zero Shortcuts — 100% Full AI):** Sử dụng **1,182 ảnh chân dung người thật khác nhau** từ tập dữ liệu công khai (`CelebA` + `RandomUser`) cùng **30 ảnh đeo khẩu trang thực tế**, kịch bản `tests/load/school-simulation.mjs` khởi tạo **4 lớp học phần (`CS_SIM_2026_01` .. `CS_SIM_2026_04`, Phòng `B4-201`)**, tạo **600 tài khoản sinh viên (`sim_stu_0001` .. `sim_stu_0600`)**, đăng ký sinh trắc học độc lập **600/600 khuôn mặt** và điểm danh **100% Full AI** với **1,220 lượt suy luận AI thực tế** và **1,846 HTTP requests (`0` lỗi 5xx)** trong **`423.28 s` (`7 phút 3.3 giây`)**.

---

## 1. Kết Quả Kiểm Duyệt Đăng Ký Khuôn Mặt (`POST /biometrics/register`)

| Loại ảnh tải lên khi đăng ký | Số lượt gọi HTTP | Kết quả duyệt | Mã HTTP & Error Code | Điểm số AI thực tế |
| --- | :---: | :---: | :---: | --- |
| Ảnh đeo khẩu trang (`mask_000.jpg` .. `mask_005.jpg`) | `6` mẫu trực tiếp (`+3` tập thô) | ❌ Từ chối | `400 MASK_DETECTED` | `maskScore = 0.9996 – 1.0000` (ngưỡng `>= 0.95`) |
| Ảnh không đạt chuẩn trong tập dataset thô | `86` (`49` góc nghiêng + `32` spoof + `3` khẩu trang + `2` đa khuôn mặt) | ❌ Tự động lọc | `400`/`403` (`FACE_NOT_FRONTAL` / `SPOOF_DETECTED` / `MULTIPLE_FACES_DETECTED`) | Chặn trước khi ghi DB |
| **600 Ảnh khuôn mặt trần độc lập** | **`600 / 600` SV** | ✅ Được duyệt | `200 OK` (`BIOMETRIC_REGISTER`) | `avg = 852 ms`, `p50 = 842 ms`, `max = 1,805 ms` (`concurrency=3`, timeout `5,000 ms`) |

## 2. Kết Quả Điểm Danh Hỗn Hợp 100% Full AI (4 Lớp × 150 SV = 600 SV)

| Trạng thái / Kịch bản điểm danh | Tổng (4 lớp) | / 1 lớp | File `.enc` | Badge UI & Ghi chú tự động |
| --- | :---: | :---: | :---: | --- |
| 🟢 Đúng giờ (On-time Full AI) | **284** | `71` | `284` | `AI` (`similarity >= 70%`, đúng GPS `B4-201`) |
| 📍 Cảnh báo GPS mềm (`~2.1 km`, đúng mặt & IP) | **24** | `6` | `24` *(từ 44 pre-capture)* | `Cảnh báo GPS` — `present` + `[AUTO] [WARNING] OUT_OF_RANGE` |
| 🟡 Đi trễ (`+20p`) Full AI | **120** | `30` | `120` | `Trễ +20p` — `[AUTO] LATE (+20m)` |
| 🔴 Vắng mặt | **80** | `20` | — | `Thủ công` |
| 🔵 Nghỉ có phép | **16** | `4` | — | `Thủ công` |
| 😷 Lỗi: Đeo khẩu trang | **36** | `9` | `36` | `Đeo khẩu trang` — `[AUTO] MASK_DETECTED` (`mask_score = 0.9917–1.0000`) |
| 👤 Lỗi: Sai khuôn mặt | **20** | `5` | `20` | `Sai khuôn mặt` — `[AUTO] LOW_SIMILARITY` (`< 0.70`) |
| 🌐 Lỗi: Sai mạng Wi-Fi/IP | **20** | `5` | `20` pre-capture | `Sai mạng Wi-Fi/IP` — `[AUTO] IP_NOT_ALLOWED` (chặn ở Lớp 1) |
| **TỔNG CỘNG** | **600** | **150** | **`504 / 504`** | **`0` lỗi 5xx** |

## 3. Thống Kê Thời Gian & Độ Trễ Toàn Chu Trình

| Giai đoạn | Công việc | Tác vụ | Thời gian | `p50` / `p95` / `p99` | Thông lượng |
| --- | --- | :---: | :---: | --- | :---: |
| Phase 0 — Load Dataset | Đọc ảnh chân dung & khẩu trang | `1,212` files | `0.91 s` | — | `1,326 files/s` |
| Phase 1 — DB Provisioning | 4 lớp, 4 ca ongoing, 600 SV | `600` SV | `1.18 s` | — | `511 rows/s` |
| Phase 2 — Login (`bcrypt`) | `600` SV + `1` GV + `1` Admin | `602` logins | `7.70 s` | `487 / 498 / 595 ms` | `78.1 logins/s` |
| Phase 3 — Đăng ký mặt | Cổng khẩu trang + `600` mặt (`c=3`) | `692` AI calls | `199.50 s` | `842 / 1,215 / 1,444 ms` | `3.47 AI/s` |
| Phase 4A — Đúng giờ | Full AI qua BullMQ (`c=2`) | `284` jobs | `115.15 s` | Queue 202: `73 / 122 / 158 ms` | `2.47 check-ins/s` |
| Phase 4B — Đi trễ (`+20p`) | Full AI qua BullMQ (`c=2`) | `120` jobs | `48.05 s` | Queue 202: `73 / 122 ms` | `2.50 check-ins/s` |
| Phase 4C — Lỗi & Cảnh báo GPS | `124` AI + `20` Lớp 1 | `144` jobs | `49.60 s` | Queue 202: `73 / 122 ms` | `2.90 jobs/s` |
| Phase 5 — Chốt Vắng/Có phép | Batch override (`4` batch) | `96` bản ghi | `0.63 s` | `158.3 ms / lớp` | `152 records/s` |
| **TỔNG (`Phase 0 → 5`)** | **Toàn bộ chu trình 600 SV** | **`1,846` HTTP** | **`423.28 s` (`7p 3.3s`)** | HTTP 202 `p50 = 73 ms` | **`0%` lỗi 5xx** |

> **Lưu ý về ảnh chụp giao diện:** Các ảnh chụp kiểm chứng từ `frontend/e2e/capture-simulation-ui.spec.ts` được cấu hình `.gitignore` (`/docs/testing/images/*.png`) để không làm nặng kho mã nguồn. Chạy lại kịch bản mô phỏng và script chụp tại máy local nếu cần tái tạo ảnh.
