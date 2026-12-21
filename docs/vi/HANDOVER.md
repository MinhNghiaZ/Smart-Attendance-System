> 🌐 Ngôn ngữ: [English](../HANDOVER.md) | **Tiếng Việt**

# Tài Liệu Bàn Giao Dự Án (v1.0 → Phase 2)

Đây là tài liệu tiếp nhận chính dành cho nhóm sinh viên EIU khóa sau kế thừa dự án **Smart Attendance System** từ nhóm thực hiện v1.0 (Trần Minh Nghĩa, Đỗ Nguyễn Quang Hùng, Trịnh Nguyễn Huy Hoàng; GVHD: ThS. Hà Minh Ngọc).

---

## 1. Tổng Quan Trạng Thái Hiện Tại

**Smart Attendance System v1.0** đã hoàn thiện chức năng lõi, đóng gói Docker 5 container, tích hợp CI tự động và được **kiểm chứng thực tế** cả trên kịch bản tải 600 sinh viên lẫn 4 buổi pilot tại EIU.

| Hạng mục | Trạng thái | Ghi chú |
| --- | --- | --- |
| Stack Docker Compose 5 container | ✅ Sẵn sàng | `frontend`, `backend`, `ai-service`, `db` (PG 18 + PostGIS 3.6 + pgvector 0.8.3), `redis` |
| Điểm danh 3 lớp thích ứng | ✅ Đã pilot thực tế | IP trường bắt buộc (`Lớp 1`) + Cảnh báo GPS mềm (`Lớp 2`) + AI/pgvector (`Lớp 3`) |
| Tự đăng ký lần đầu & duyệt khuôn mặt | ✅ Đã pilot thực tế | Tự đăng ký khi `face_embedding IS NULL` + hàng đợi `PENDING_FACE_REVIEW` qua SSE |
| Web portal 3 vai trò (Admin / GV / SV) | ✅ Sẵn sàng | `27` trang Next.js App Router (`vi`/`en`), xuất ExcelJS phía client, import Excel SV |
| SSE thời gian thực + polling dự phòng | ✅ Sẵn sàng | Kênh Redis Pub/Sub `smart-attendance:attendance:events` |
| Bảo mật cơ bản & dọn ảnh định kỳ | ✅ Sẵn sàng | HttpOnly JWT + xoay vòng RT + 2FA + Google OAuth + AES-256-GCM + `X-AI-Service-Key` + cron dọn ảnh kỳ đã đóng |
| Kiểm thử tự động & GitHub Actions CI | ✅ Xanh | `770` test lõi (`555` BE Jest, `72` E2E, `115` FE Vitest, `28` AI unittest) + `26` spec Playwright CI |
| Siết Zero-Trust & vector thu hồi theo user | ⏳ Phase 2 | Xem [`ROADMAP.md`](ROADMAP.md) |

## 2. Kiểm Kê Hệ Thống

- **5 container:** `attendance-frontend` (`:3000`), `attendance-backend` (`:3001`), `smart-attendance-ai` (`:8000`, nội bộ), `vector-geo-db` (`:5432`), `attendance-redis` (`:6379`).
- **CSDL (17 bảng, Prisma 7, khóa chính `uuidv7()` gốc):** `role`, `user`, `student_profile`, `lecturer_profile`, `semester`, `subject`, `room`, `allowed_network`, `class_section`, `section_schedule`, `enrollment`, `class_session`, `attendance`, `attendance_details`, `attendance_dispute`, `system_configurations`, `audit_logs`. Nguồn sự thật: [`backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma).
- **API (17 controller NestJS + 2 endpoint AI nội bộ):** Xem [`docs/vi/api_design.md`](api_design.md) và Swagger UI tại `/api/docs`.
- **Frontend (27 trang):**
  - Công khai: `/`, `/login`, `/forgot-password`, `/unauthorized`
  - Admin (`10`): `/admin/{dashboard,users,subjects,rooms,network,classes,classes/[id],setup-class,logs,settings}`
  - Giảng viên (`7`): `/lecturer/{dashboard,classes,classes/[id],timetable,students,disputes,settings}`
  - Sinh viên (`6`): `/student/{dashboard,face-register,checkin/[session_id],history,disputes,settings}`
- **4 Cron job (`Asia/Ho_Chi_Minh`, khóa Redis):** `SessionGenerationJob` (`0 2 * * *`), `AttendanceImageCleanupJob` (`0 3 * * 0`), `SessionStatusUpdateJob` (`*/5 * * * *`), `AttendanceFinalizationJob` (`* * * * *`).
- **2 luồng SSE:** `GET /attendance/jobs/:jobId/events` (sinh viên, tự đóng sau 45s) và `GET /attendance/sessions/:sessionId/live` (giảng viên).

## 3. Tóm Tắt Kết Quả Pilot Thực Tế & Benchmark

### Pilot Thực Tế 4 Buổi Tại EIU
Thực hiện trên 2 lớp thật (`63 + 34 = 97` lượt ghi danh):
- **Tổng lượt sinh viên đi học:** `156` lượt qua 4 buổi; **`375` lượt chụp xác minh Lớp 3**.
- **Tỷ lệ tự điểm danh qua web:** tăng từ **`85.4%` → `92.9%`** (Buổi 1 → Buổi 4).
- **Số lần thử lại / 1 lần đạt Lớp 3:** giảm từ **`3.69×` → `1.58×`** sau khi sửa quyền camera/GPS trên iOS, tối ưu UI màn hình nhỏ và gỡ bỏ kiểm tra kính râm gây lỗi.
- **Độ chính xác GPS:** **`93.93%`** nằm trong bán kính `50 m` (trung vị **`4.56 m`**).
- **Chống gian lận (Buổi 4):** Ghi nhận 1 trường hợp cố tình điểm danh từ xa ngoài trường và bị chặn ngay ở Lớp 1 (`IP_NOT_ALLOWED`).

### Số Liệu Hiệu Năng Đã Kiểm Chứng
- **Load test HTTP (`tests/load/load-test.mjs`):** `1,150` request đồng thời (`50 → 150` user), `159.2–337.2 req/s`, **`0%` lỗi 5xx**; burst 1 IP `150` req → `100` OK + `50` `429`.
- **CSDL (PG 18):** PostGIS `ST_DWithin` trung vị `1.28 ms`; pgvector HNSW (`m=16, ef_construction=64`) 1:N `1.38 ms` (1k), `3.31 ms` (5k), `4.33 ms` (10k vector).
- **AI CPU sau tối ưu (`N=30`, host 12 luồng):** `C=1: 1.34 req/s (p50 728 ms)` → `C=8: 5.29 req/s (p50 1,327 ms)` (tăng mạnh so với mốc cũ `~1.0 req/s`).
- **BullMQ HTTP 202 ingestion (`C=50`):** `p50 = 251 ms` (`179.9 req/s`).
- **Mô phỏng Full-AI 600 sinh viên (10/12/2026):** `600` khuôn mặt khác nhau / `4` lớp × `150` SV, `1,846` HTTP request, `1,220` lượt AI thật, **`423.28 s` (`7 phút 3.3 giây`)**, `p50` HTTP 202 `73 ms`, **`0%` lỗi 5xx**.

> **Lưu ý:** Không sử dụng số liệu trong `docs/archive/benchmarks/` làm số liệu hiện hành vì đó là kết quả cũ tháng 8/2026 trước khi tinh gọn `buffalo_l` và thêm `run_in_threadpool`.

## 4. Các Quyết Định Kỹ Thuật Quan Trọng — Không Được Vô Tình Phá Vỡ

1. **Đã gỡ kiểm tra kính râm (`18/11/2026`):** Bị dương tính giả trên kính cận trong suốt ở buổi pilot 3. Chỉ thêm lại nếu có bước xử lý chống lóa và đánh giá định lượng.
2. **Cảnh báo GPS mềm (Adaptive Soft GPS Warning):** Tránh khóa oan sinh viên ngồi trong phòng bị trôi tín hiệu GPS. Khi IP (`Lớp 1`) và mặt (`Lớp 3`) đạt nhưng GPS lệch/timeout, vẫn chấp nhận `present`/`late` kèm `[WARNING] OUT_OF_RANGE` (`2/3`) và mở `LocationGuideModal`.
3. **Tự đăng ký lần đầu & chống vượt rào:** Check-in đầu tiên khi `face_embedding IS NULL` tự đăng ký (`[FIRST_TIME_AUTO_REGISTER]`) sau khi đạt liveness + khẩu trang + chính diện. `isReRegistration=true` bắt buộc có lần thử thất bại trước đó trong cùng buổi và đẩy sang `PENDING_FACE_REVIEW` để giảng viên duyệt.
4. **Chỉnh tay giữ nguyên tag lỗi lịch sử:** `overrideSingleAttendance` / `batchOverrideAttendance` giữ nguyên mã lỗi cũ trong `attendance.note` và `verification_summary`, ghi lý do chỉnh tay vào `audit_logs`, và loại bản ghi `MANUAL` khỏi hàng đợi duyệt khuôn mặt.
5. **Bất biến khóa mã hóa & ma trận:** Không đổi `BIOMETRIC_ENCRYPTION_KEY`, `EMBEDDING_TRANSFORM_SECRET` hay xóa `matrix_v1.bin` sau khi đã có sinh viên đăng ký nếu chưa có quy trình di trú.
6. **`system_configurations` chưa có API CRUD:** Đang quản lý trực tiếp trong DB/seed (ví dụ `face_recognition.min_confidence = 0.70`, fallback `0.65`, cache Redis 5 phút).
7. **Mọi quyết định thực hiện ở server:** Không bao giờ gửi tọa độ/bán kính phòng về client; luôn lấy `studentId` từ JWT; frontend không tự suy luận `present`/`absent` từ số bước.

## 5. Hạn Chế Đã Biết & Checklist Trước Khi Public Repo

1. **Cổng host trong `docker-compose.yml` gốc:** Cổng `3001`, `5432`, `6379` đang được publish — cần tạo `docker-compose.prod.yml` hoặc chặn firewall trước khi chạy production công khai.
2. **Tin cậy header IP (`getClientIp`):** `backend/src/common/utils/client-ip.util.ts` ưu tiên `cf-connecting-ip`, `x-forwarded-for`, `x-real-ip` — cần đảm bảo không thể truy cập trực tiếp vào cổng `3000`/`3001` bỏ qua Nginx/Cloudflare.
3. **MediaPipe tải từ CDN:** Nên tự host WASM/model trong `frontend/public/` ở Phase 2 để không phụ thuộc Internet ngoài và siết được CSP.
4. **Kiểm tra lịch sử Git:** `.gitignore` chỉ áp dụng cho commit tương lai. Xem [`docs/vi/local-data-and-ai-security.md`](local-data-and-ai-security.md) để rà soát dữ liệu cũ trước khi đổi repo sang public.
5. **Giới hạn mật mã hiện tại:** `OrthogonalTransformService` dùng 1 ma trận toàn cục `matrix_v1.bin` chung cho mọi sinh viên (chưa thu hồi/ẩn danh chéo theo từng người theo ISO/IEC 24745). Hướng nâng cấp nằm ở [`ROADMAP.md`](ROADMAP.md) Nhánh 2.
6. **Khoảng trống CI:** Chưa chạy E2E với DB thật, ESLint toàn repo và benchmark độ chính xác AI trên tập dữ liệu gán nhãn trong GitHub Actions.

## 6. Checklist Ngày Đầu Tiếp Nhận Cho Nhóm Kế Thừa

- [ ] Clone repo và đọc [`README.vi.md`](../../README.vi.md), tài liệu này và [`ROADMAP.md`](ROADMAP.md).
- [ ] Nhận bàn giao/đổi mới **bí mật production** qua kênh bảo mật riêng (không qua Git): `backend/.env`, `ai-service/.env`, cấu hình Nginx/Cloudflare, tài khoản SMTP.
- [ ] Chạy thử môi trường local hybrid (`docker-compose.dev.yml` + NestJS + Next.js).
- [ ] Chạy cả 4 bộ test tự động (`backend` Jest, `frontend` Vitest, `ai-service` unittest, Playwright visual specs).
- [ ] Kiểm tra VM triển khai (nếu được bàn giao), kiểm tra dung lượng đĩa trống (máy tham chiếu từng còn `5.5 GB` trống / `81%` đã dùng), và sao lưu `pg_dump` + `biometric-storage` trước khi chỉnh sửa.
- [ ] Đọc [`docs/ui-copy-guidelines.md`](../ui-copy-guidelines.md) trước khi sửa câu chữ giao diện (ví dụ duyệt khiếu nại chuyển sang `excused`, không phải `present`).
- [ ] Chọn nhánh công việc Phase 2 trong [`ROADMAP.md`](ROADMAP.md) và bật branch protection trên `main` yêu cầu đủ 4 job CI.
