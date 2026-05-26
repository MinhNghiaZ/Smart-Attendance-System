# Sổ Tay Lệnh (Cheatsheet) — AI Service

Tài liệu này tổng hợp toàn bộ các câu lệnh cần dùng để phát triển, vận hành, kiểm thử và quản lý dự án **AI Service** (FastAPI, InsightFace, MiniFASNet).

---

## 1. Vận Hành Với Docker Compose (Khuyên Dùng)

Các lệnh chạy trong thư mục chứa file `docker-compose.yml` (Thư mục gốc `d:\Smart-Attendance-System`).

```bash
# Khởi động dịch vụ và build lại container (khi thay đổi Dockerfile hoặc requirements.txt)
docker compose up --build

# Khởi động dịch vụ dưới nền (Background / Detached mode)
docker compose up -d

# Xem log thời gian thực của container AI Service
docker compose logs -f ai-service

# Dừng và xóa toàn bộ container, mạng ảo (Network)
docker compose down

# Truy cập vào terminal bên trong container đang chạy để debug
docker compose exec ai-service sh
```

---

## 2. Kiểm Thử API (API Verification & Curl)

Địa chỉ mặc định:
* **Interactive Swagger UI (OpenAPI Docs):** `http://localhost:8000/docs`
* **Health Check Endpoint:** `http://localhost:8000/health`

### 🔍 Kiểm tra sức khỏe (Health Check)
```bash
curl http://localhost:8000/health
```
*Kết quả mong đợi:*
```json
{
  "status": "ok",
  "model": "insightface",
  "antispoof": "loaded"
}
```

### 👤 Đăng ký khuôn mặt (Register Face)
Gửi yêu cầu upload ảnh cùng mã nhân viên và tên hiển thị:
```bash
curl -X POST "http://localhost:8000/api/faces/register" \
  -F "person_id=EMP001" \
  -F "name=Nguyen Van A" \
  -F "file=@C:/duong/dan/anh_chup_mat.jpg"
```

### 👁️ Nhận diện khuôn mặt (Recognize Face)
Gửi ảnh chứa khuôn mặt để so khớp với cơ sở dữ liệu và kiểm tra chống giả mạo (Liveness check):
```bash
curl -X POST "http://localhost:8000/api/faces/recognize" \
  -F "file=@C:/duong/dan/anh_can_check.jpg"
```

### 📦 Phát hiện khuôn mặt (Detect Face Only)
Chỉ trả về các tọa độ bounding box của các khuôn mặt phát hiện được (không so khớp danh tính):
```bash
curl -X POST "http://localhost:8000/api/faces/detect" \
  -F "file=@C:/duong/dan/anh_can_detect.jpg"
```

### 📋 Danh sách người dùng đã đăng ký (List Registered)
```bash
curl http://localhost:8000/api/faces
```

### ❌ Xóa người dùng khỏi cơ sở dữ liệu (Delete Registered)
```bash
curl -X DELETE http://localhost:8000/api/faces/EMP001
```

---

## 3. Quản Lý File Dữ Liệu
* **Embeddings (.npy):** Toàn bộ dữ liệu đặc trưng khuôn mặt được lưu trữ cục bộ dưới dạng file `.npy` tại:
  `ai-service/data/embeddings/`
* **Anti-Spoofing Model:** File ONNX được lưu trữ tại:
  `ai-service/models/MiniFASNetV2.onnx`

---

## 4. Phát Triển Local (Môi trường ảo .venv)

# Mỗi máy tự tạo folder .venv để cái IDE ko báo lỗi của cái ai-service (ko cài vẫn chạy được bình thường)

# Tạo môi trường ảo .venv
python -m venv .venv

# Kích hoạt môi trường ảo (Windows PowerShell)
.venv\Scripts\activate

# Kích hoạt môi trường ảo (Windows CMD)
.venv\Scripts\activate.bat

# Kích hoạt môi trường ảo (Linux / macOS)
source .venv/bin/activate

# Cài đặt toàn bộ thư viện (nếu máy có sẵn C++ compiler)
pip install -r requirements.txt

# Cài đặt phiên bản không cần C++ compiler (Windows Python 3.13)
pip install fastapi "uvicorn[standard]" python-multipart onnxruntime opencv-python-headless numpy
```

### Chạy ứng dụng local
```bash
# Chạy ứng dụng FastAPI ở chế độ Auto-Reload (tự động tải lại khi sửa code)
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
