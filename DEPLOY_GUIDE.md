# Hướng Dẫn Deploy — Smart Attendance System

## Yêu Cầu Tối Thiểu

| Yêu cầu | Phiên bản |
|---|---|
| Docker Engine | 24.0 trở lên |
| Docker Compose | v2 (plugin, không phải `docker-compose` v1 riêng lẻ) |
| RAM server | ≥ 2 GB (khuyến nghị 4 GB để build thoải mái) |
| Ổ đĩa trống | ≥ 5 GB (cho Docker images + database) |

Kiểm tra: `docker compose version` — phải hiện `Docker Compose version v2.x.x`

---

## Các Bước Triển Khai

### Bước 1 — Cấu Hình Biến Môi Trường

Sao chép file mẫu và điền vào các giá trị bắt buộc:

```bash
cp backend/.env.example backend/.env
python scripts/setup_ai_service_key.py
```

Mở `backend/.env` và chỉnh sửa **bắt buộc** các dòng sau:

```env
# ⚠️ QUAN TRỌNG: Thay <IP_SERVER> bằng địa chỉ IP thực của máy chủ
ALLOWED_ORIGIN=http://<IP_SERVER>:3000

# Ví dụ nếu IP server là 192.168.1.100:
# ALLOWED_ORIGIN=http://192.168.1.100:3000
```

> Nếu bỏ qua bước này, trình duyệt sẽ bị lỗi **CORS** và không thể giao tiếp với API.

---

### Bước 2 — Build & Khởi Động Toàn Bộ Hệ Thống

```bash
docker compose up --build -d
```

Lần đầu chạy sẽ mất **5–15 phút** (tải và build Docker images).
Các lần tiếp theo chỉ mất **1–2 phút** (dùng cache).

Theo dõi tiến trình (tùy chọn):
```bash
docker compose logs -f
```

---

### Bước 3 — Kiểm Tra Hệ Thống

```bash
docker compose ps
```

Tất cả 5 container phải ở trạng thái `Up`:

```
NAME                    STATUS
vector-geo-db           Up (healthy)
attendance-redis        Up (healthy)
smart-attendance-ai     Up
attendance-backend      Up
attendance-frontend     Up
```

---

### Bước 4 — Truy Cập Hệ Thống

| Thành phần | URL | Ghi chú |
|---|---|---|
| 🌐 **Giao diện Web** | `http://<IP_SERVER>:3000` | Trang đăng nhập |
| ⚙️ **Backend API** | `http://<IP_SERVER>:3001` | REST API |
| 📚 **Swagger UI** | `http://<IP_SERVER>:3001/api/docs` | Tài liệu API |
| 🤖 **AI Health** | `http://ai-service:8000/health` | Chỉ truy cập từ mạng Docker của backend |

AI không mở cổng host trong bản deploy. Nếu backend chạy trên host, dùng
`docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service`
để chỉ mở AI tại `127.0.0.1:8000`. Khóa `AI_SERVICE_API_KEY` phải giống nhau trong
`backend/.env` và `ai-service/.env`; script thiết lập ở bước 1 đồng bộ khóa mà không in ra.
Xem [chính sách dữ liệu và AI](docs/architecture/local-data-and-ai-security.md).

---

## Tài Khoản Demo (Seed Data)

Seed data được tự động nạp vào lần khởi động đầu tiên.

| Vai trò | Tên đăng nhập | Mật khẩu | Họ và tên |
|---|---|---|---|
| **Admin** | `admin` | `SeedPass@2025` | System Administrator |
| **Giảng viên** | `lec_nguyen` | `SeedPass@2025` | Nguyễn Văn An |
| **Giảng viên** | `lec_tran` | `SeedPass@2025` | Trần Thị Bích |
| **Sinh viên** | `stu_2211001` | `SeedPass@2025` | Phạm Văn Hùng |
| **Sinh viên** | `stu_minhnghia` | `SeedPass@2025` | Minh Nghĩa |

---

## Xử Lý Sự Cố

### Xem log của một service cụ thể
```bash
docker compose logs -f backend    # Log NestJS
docker compose logs -f frontend   # Log Next.js
docker compose logs -f db         # Log PostgreSQL
```

### Kiểm tra log migration/seed
```bash
docker compose logs backend | grep -E "(migration|seed|🌱|✅|🚀)"
```

### Khởi động lại một service
```bash
docker compose restart backend
```

### Rebuild và khởi động lại (khi có cập nhật code)
```bash
docker compose up -d --build
```

### Dừng toàn bộ hệ thống
```bash
docker compose down          # Dừng container, giữ dữ liệu
docker compose down -v       # ⚠️ Dừng container VÀ XÓA TOÀN BỘ DỮ LIỆU
```
