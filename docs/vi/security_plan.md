> 🌐 Ngôn ngữ: [English](../architecture/security_plan.md) | **Tiếng Việt**

# Kế Hoạch Bảo Mật & Mô Hình Đe Dọa

Tài liệu tổng hợp các **biện pháp bảo mật đã triển khai** trong Smart Attendance System v1.0, rủi ro còn tồn tại và lộ trình siết bảo mật Phase 2. Xem thêm [`local-data-and-ai-security.md`](local-data-and-ai-security.md).

---

## 1. Các Biện Pháp Bảo Mật Đã Triển Khai

| Tầng | Biện pháp | Vị trí mã nguồn | Trạng thái |
| --- | --- | --- | --- |
| **Xác thực** | JWT cookie `HttpOnly` (`access_token`, `refresh_token`) + xoay vòng RT + blacklist Redis | `backend/src/auth/` | ✅ Hoàn tất |
| **2FA & SSO** | OTP Email 2FA tùy chọn (`ENABLE_2FA`) + xác thực Google OAuth | `backend/src/auth/auth.controller.ts` | ✅ Hoàn tất |
| **Phân quyền RBAC** | Global `JwtAuthGuard` + `RolesGuard` (mặc định chặn, mở qua `@Public()`) | `backend/src/app.module.ts` | ✅ Hoàn tất |
| **Guard Route Frontend** | Next.js 16 proxy bảo vệ `/admin`, `/lecturer`, `/student` | `frontend/src/proxy.ts` | ✅ Hoàn tất |
| **Giới hạn tốc độ** | Global `ThrottlerGuard` (`100/60s`), login (`5/60s`), check-in/biometrics (`10/60s`) | `app.module.ts`, controllers | ✅ Hoàn tất |
| **Kiểm tra đầu vào & file** | `CustomValidationPipe` (`whitelist: true`), Multer RAM 5 MB, kiểm tra magic bytes JPEG/PNG/WebP | `common/pipes/`, `biometrics/` | ✅ Hoàn tất |
| **Chống IDOR** | Luôn lấy `studentId` từ JWT `req.user.sub`; kiểm tra sở hữu/lớp dạy khi đọc ảnh | `biometrics.controller.ts`, `attendance.controller.ts` | ✅ Hoàn tất |
| **Ranh giới AI Service** | Mạng `inference-net` riêng (không publish port prod) + `X-AI-Service-Key` trước parse multipart; stateless | `docker-compose.yml`, `ai-service/main.py` | ✅ Hoàn tất |
| **Mã hóa ảnh sinh trắc** | `AES-256-GCM` cho ảnh gốc & ảnh điểm danh (`BIOMETRIC_ENCRYPTION_KEY`) + rollback khi lỗi DB | `biometric-storage.service.ts`, `attendance-storage.service.ts` | ✅ Hoàn tất |
| **Bảo vệ vector 512-d** | Biến đổi trực giao `matrix_v1.bin` trước khi lưu/so khớp pgvector | `common/crypto/orthogonal-transform.service.ts` | ✅ Hoàn tất *(v1 toàn cục)* |
| **Tự động hủy ảnh cũ** | Cron xóa ảnh điểm danh `.enc` của học kỳ đã đóng (Chủ nhật 03:00 VN) | `jobs/tasks/attendance-image-cleanup.job.ts` | ✅ Hoàn tất |
| **Chống gian lận mạng** | Bắt buộc khớp CIDR trường Lớp 1 (`allowed_network`, `ipaddr.js`, cache Redis) | `backend/src/network/` | ✅ Hoàn tất |
| **Bảo mật tọa độ phòng** | PostGIS `ST_DWithin` chỉ chạy trên server; không gửi tọa độ/bán kính về client | `backend/src/geofencing/` | ✅ Hoàn tất |
| **Chống giả mạo & cam ảo** | `MiniFASNetV2.onnx` (`th=0.45`) + MobileNetV2 khẩu trang (`th=0.95`) + `VirtualCameraGuard` | `ai-service/app/`, `frontend/` | ✅ Hoàn tất |
| **Security Headers** | Helmet (NestJS) + `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (Next.js) | `backend/src/main.ts`, `frontend/next.config.ts` | ✅ Hoàn tất |
| **Nhật ký kiểm toán** | Ghi `audit_logs` JSONB cho đăng nhập, chỉnh tay, cấu hình, sinh trắc học, cron dọn ảnh | `backend/src/audit-logs/` | ✅ Hoàn tất |
| **Ẩn lỗi hệ thống** | `HttpExceptionFilter` ẩn stack trace 5xx, chuẩn hóa `ErrorCode` song ngữ | `backend/src/common/filters/` | ✅ Hoàn tất |
| **Kiểm tra cấu hình boot** | Từ chối chạy nếu thiếu/yếu JWT secrets, AES key (64 hex), AI key | `backend/src/config/env.validation.ts` | ✅ Hoàn tất |

## 2. Rủi Ro Còn Tồn Tại & Hướng Xử Lý Phase 2

| Mức độ | Rủi ro | Giảm thiểu hiện tại | Hành động Phase 2 ([`ROADMAP.md`](ROADMAP.md)) |
| --- | --- | --- | --- |
| **Cao** | `docker-compose.yml` gốc publish cổng `3001`, `5432`, `6379` | Hướng dẫn chặn firewall | Thêm `docker-compose.prod.yml` đóng cổng nội bộ |
| **Cao** | Gọi thẳng bỏ qua Nginx có thể giả mạo `CF-Connecting-IP` / `X-Forwarded-For` | Runbook Nginx + Cloudflare | Chỉ tin header từ dải IP proxy đã cấu hình trong `getClientIp()` + bind FE `127.0.0.1` |
| **Trung bình** | `matrix_v1.bin` dùng chung chưa thu hồi riêng từng người (ISO/IEC 24745) | Lưu ngoài DB trên Docker volume | Nâng cấp FWHT 3 lớp HKDF-SHA256 (`matrix_version = 2`) |
| **Trung bình** | App giả GPS (Android) | Lớp 1 IP và Lớp 3 khuôn mặt vẫn kiểm soát; GPS lưu để audit | App native hoặc định vị Wi-Fi/BLE nếu phòng yêu cầu cao |
| **Trung bình** | Đổi tên camera ảo & deepfake thời gian thực | `MiniFASNetV2` kiểm tra kết cấu ảnh | Challenge-response liveness & đánh giá ISO/IEC 30107-3 |
| **Trung bình** | Tải MediaPipe từ CDN ngoài, chưa bật CSP chặt | Header bảo mật nền của Next.js | Self-host WASM/model tại `frontend/public/` và bật CSP |
| **Thấp** | Dữ liệu test cũ có thể còn trong lịch sử git | `.gitignore` chặn commit mới; đã ẩn thông tin cá nhân trong archive & seed | Kiểm kê lịch sử git trước khi public |

## 3. Lưu Ý Pháp Lý

Trước khi triển khai diện rộng toàn trường, cần rà soát quy trình thu thập/lưu trữ dữ liệu sinh trắc học theo **Nghị định 13/2023/NĐ-CP** (thông báo/đồng thuận người dùng, thời hạn lưu ảnh qua `CRON_IMAGE_RETENTION_GRACE_DAYS` và quy trình xóa `DELETE /biometrics/:studentId`).
