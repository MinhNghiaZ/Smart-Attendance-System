> 🌐 Ngôn ngữ: [English](../DEPLOYMENT.md) | **Tiếng Việt**

# Hướng Dẫn Triển Khai & Vận Hành

Tài liệu triển khai production và local cho hệ thống 5 container **Smart Attendance System** sử dụng Docker Compose, Nginx và Cloudflare SSL.

---

## 1. Yêu Cầu Hạ Tầng & Cấu Hình Tham Chiếu

| Yêu cầu | Tối thiểu | Khuyến nghị |
| --- | --- | --- |
| Docker Engine / Compose | Docker 24+, Compose v2 | Bản LTS mới nhất |
| CPU | 2 vCPU (`x86-64` hỗ trợ AVX2) | 4+ vCPU (nếu tải đỉnh đầu giờ lớn) |
| RAM | 3.8–4 GB *(bật swap khi build)* | 8 GB |
| Ổ đĩa trống | ≥ 8 GB | 20+ GB (images + `buffalo_l` + DB + ảnh mã hóa) |

**Mức tiêu thụ thực tế trên VM tham chiếu `cit-sas` (Ubuntu 5.15 x86_64, 2 vCPU Intel Core i7-12700K, 3.8 GiB RAM, 30 GB disk — trạng thái nghỉ):**

| Container | RAM nghỉ |
| --- | --- |
| `smart-attendance-ai` | `~777.5 MiB` |
| `attendance-backend` | `~152.8 MiB` |
| `attendance-frontend` | `~103.8 MiB` |
| `vector-geo-db` | `~59.4 MiB` |
| `attendance-redis` | `~8.6 MiB` |

> Theo dõi dung lượng đĩa định kỳ trên VM 30 GB (máy tham chiếu từng đạt `81%` / còn `5.5 GB` trống sau nhiều lần rebuild). Chạy `docker image prune -f` sau khi cập nhật.

## 2. Cấu Hình Biến Môi Trường

```sh
cp backend/.env.example backend/.env
cp ai-service/.env.example ai-service/.env
python scripts/setup_ai_service_key.py
```

Sinh khóa bảo mật bằng Node.js:

```sh
# Chạy 2 lần cho JWT_SECRET và JWT_REFRESH_SECRET (PHẢI khác nhau)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# BIOMETRIC_ENCRYPTION_KEY (đúng 64 ký tự hex = 32 bytes)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Điền các biến quan trọng vào `backend/.env`:
- `DATABASE_URL`, `REDIS_HOST=redis`, `REDIS_PORT=6379`, `REDIS_PASSWORD`
- `JWT_SECRET`, `JWT_REFRESH_SECRET` (khác nhau, ≥ 32 ký tự)
- `ALLOWED_ORIGIN=https://<DOMAIN_CUA_BAN>` (tránh lỗi CORS)
- `AI_SERVICE_URL=http://ai-service:8000`, `AI_SERVICE_API_KEY` (đã đồng bộ với `ai-service/.env`)
- `BIOMETRIC_ENCRYPTION_KEY` (64 hex), `EMBEDDING_TRANSFORM_SECRET` (≥ 32 ký tự)
- `BIOMETRIC_STORAGE_PATH=/app/storage/biometrics`, `ATTENDANCE_STORAGE_PATH=/app/storage/attendance`
- `ENABLE_2FA=true` và các biến `MAIL_*` nếu dùng gửi OTP/quên mật khẩu.

> [!CAUTION]
> **Cảnh báo bất biến dữ liệu:** Tuyệt đối không thay đổi hoặc làm mất `BIOMETRIC_ENCRYPTION_KEY`, `EMBEDDING_TRANSFORM_SECRET` hay xóa `matrix_v1.bin` trong volume `biometric-storage` sau khi sinh viên đã đăng ký mặt. Toàn bộ ảnh `.enc` và vector `512-d` cũ sẽ không giải mã hoặc so khớp được nữa.

## 3. Khởi Động Hệ Thống

```sh
# Full stack (Production / Demo)
docker compose up --build -d
docker compose ps
docker compose logs -f backend ai-service
```

Lần build đầu mất khoảng 5–15 phút. Khi DB trống, `backend/docker-entrypoint.sh` tự chạy `prisma migrate deploy` và `prisma db seed`.

**Tài khoản mẫu (chỉ tạo khi DB trống):** `admin`, `lec_nguyen`, `lec_tran`, `lec_le`, `stu_2211001`..`stu_2211008`, `stu_minhnghia` — mật khẩu mặc định `SeedPass@2025`. **Bắt buộc đổi mật khẩu ngay trên server thật.**

**Chế độ phát triển kết hợp (local hot-reload):**

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service
```

## 4. Cấu Hình Nginx Reverse Proxy Sau Cloudflare SSL

Trình duyệt di động **bắt buộc HTTPS** để cấp quyền Camera và GPS. Ba điểm cấu hình sống còn trong Nginx:
1. `client_max_body_size 10M;` — tránh lỗi `413` khi tải ảnh khuôn mặt/bằng chứng.
2. `set_real_ip_from` (các dải IP Cloudflare) + `real_ip_header CF-Connecting-IP;` — để kiểm tra IP Lớp 1 lấy đúng IP thật của sinh viên.
3. `proxy_buffering off;`, `proxy_cache off;`, `proxy_read_timeout 3600s;` — để luồng SSE điểm danh thời gian thực không bị kẹt.

(Sử dụng khối cấu hình Nginx mẫu tại [`docs/DEPLOYMENT.md`](../DEPLOYMENT.md#4-production-nginx--cloudflare-ssl-reverse-proxy).)

### Checklist Siết Bảo Mật Production
- [ ] Chặn hoặc bỏ publish cổng host **`3001`**, **`5432`**, **`6379`** qua firewall / `docker-compose.prod.yml`.
- [ ] Bind frontend ở `127.0.0.1:3000:3000` để không thể gọi thẳng bỏ qua Nginx/Cloudflare và giả mạo header IP.
- [ ] Giới hạn hoặc tắt truy cập công khai tới Swagger `/api/docs`.
- [ ] Cấu hình đúng dải CIDR trường tại `/admin/network` và kiểm thử từ cả Wi-Fi trường lẫn 4G/5G.
- [ ] Đặt `CRON_IMAGE_RETENTION_GRACE_DAYS` (ví dụ `14` hoặc `30`) nếu cần giữ ảnh mã hóa sau khi đóng học kỳ để xử lý khiếu nại muộn.

## 5. Nạp Model AI Offline

`MiniFASNetV2.onnx` (~1.7 MB) và `mask_detector.onnx` (~9.6 MB) đã có sẵn trong `ai-service/models/`. Nếu server không có Internet để tải `buffalo_l` (~300 MB):

```sh
docker cp ./buffalo_l smart-attendance-ai:/root/.insightface/models/
docker compose restart ai-service
```

## 6. Sao Lưu, Khôi Phục & Xử Lý Sự Cố

```sh
# Sao lưu DB PostgreSQL 18
docker exec -t vector-geo-db pg_dump -U "${POSTGRES_USER:-admin}" -d "${POSTGRES_DB:-smart_attendance_db}" -F c -b -f /tmp/backup.dump
docker cp vector-geo-db:/tmp/backup.dump ./backup_$(date +%F).dump
docker exec vector-geo-db rm -f /tmp/backup.dump

# Sao lưu ảnh mã hóa AES-256-GCM & matrix_v1.bin
docker cp attendance-backend:/app/storage ./storage_backup_$(date +%F)

# Khôi phục DB
docker cp ./backup_YYYY-MM-DD.dump vector-geo-db:/tmp/restore.dump
docker exec -t vector-geo-db pg_restore -U "${POSTGRES_USER:-admin}" -d "${POSTGRES_DB:-smart_attendance_db}" --clean --if-exists /tmp/restore.dump
docker exec vector-geo-db rm -f /tmp/restore.dump

# Vận hành hằng ngày
docker compose logs -f --tail=100 backend
docker compose logs -f --tail=100 ai-service
docker compose up -d --build backend
docker image prune -f
# CẢNH BÁO: `docker compose down -v` XÓA TOÀN BỘ DỮ LIỆU DB & ẢNH SINH TRẮC!
```
