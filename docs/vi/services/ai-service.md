> 🌐 Ngôn ngữ: [English](../../../ai-service/README.md) | **Tiếng Việt**

# AI Service (`smart-attendance-ai`)

Microservice FastAPI + ONNX Runtime CPU phi trạng thái (stateless), chỉ đảm nhiệm phát hiện khuôn mặt, kiểm tra góc mặt/khoảng cách, chấm điểm khẩu trang, chống giả mạo (liveness) và trích xuất embedding ArcFace 512 chiều. **Dịch vụ không lưu ảnh hay vector xuống ổ đĩa hoặc DB.** Toàn bộ định danh, biến đổi trực giao và so khớp pgvector nằm ở `backend/`.

## Hợp Đồng API Hiện Hành

| Phương thức | Đường dẫn | Xác thực | Ghi chú |
| --- | --- | --- | --- |
| `GET` | `/health` | Không (chỉ mạng nội bộ) | Trả trạng thái engine (`model`, `antispoof`, `mask_detector`). |
| `POST` | `/api/faces/verify` | Header `X-AI-Service-Key` | `multipart/form-data`, field `file`, tối đa **5 MB**. Xác thực trước khi parse multipart. Các route register/recognize/detect/list/delete cũ đã gỡ. |

### Pipeline `POST /api/faces/verify` & Mã Lỗi

Suy luận ONNX CPU được chạy qua `run_in_threadpool` để không chặn event loop cho `/health` và request đồng thời.

1. **Phát hiện & căn chỉnh (`app/face_engine.py`):** InsightFace `buffalo_l` tinh gọn với `allowed_modules=["detection", "recognition"]` (SCRFD `640×640` + ArcFace ResNet-50 512-d). Tự xoay ảnh theo EXIF, retry đệm viền 30% khi mặt quá sát, fallback xoay 90°/270°, lọc khuôn mặt tiền cảnh chiếm ưu thế (`>= 2.5×` diện tích để bỏ qua bạn ngồi phía sau), và đệm 25% khi mặt gần viền để MiniFASNetV2 đủ ngữ cảnh.
   - `400 NO_FACE_DETECTED` — không thấy mặt
   - `400 MULTIPLE_FACES_DETECTED` — ≥ 2 mặt tương đương kích thước
   - `400 FACE_TOO_CLOSE` — chiều rộng/cao khuôn mặt `>= 85%` khung hình gốc
   - `400 FACE_NOT_FRONTAL` — không đạt kiểm tra chính diện 5 điểm mốc (`app/face_orientation.py`)
2. **Phát hiện khẩu trang (`app/mask_engine.py`):** `models/mask_detector.onnx` (MobileNetV2, `224×224`, kiểm tra SHA-256 lúc khởi động).
3. **Chống giả mạo (`app/antispoof_engine.py`):** `models/MiniFASNetV2.onnx` (`80×80`, `2.7×` crop, mặc định `FAS_THRESHOLD=0.45`).
   - Nếu `is_real == False` **và** `mask_score >= 0.95` → trả `400 MASK_DETECTED` để hướng dẫn tháo khẩu trang.
   - Ngược lại → trả `403 SPOOF_DETECTED`.
4. **Kết quả `200 OK`:** `{ is_real, real_score, fake_score, mask_score, embedding[512], bbox }`.
5. **Lỗi khác:** `401 Unauthorized` (thiếu/sai khóa), `413` (> 5 MB), `422` (thiếu `file`), `500` (lỗi tạm thời — BullMQ retry), `503` (cấu hình khóa lỗi).

> [!NOTE]
> **Module kiểm tra kính râm đã gỡ bỏ ngày 18/11/2026** do gây dương tính giả với kính cận trong suốt ở buổi pilot thứ 3. Không bật lại nếu chưa có bước xử lý chống lóa và đánh giá bài bản (xem [`docs/vi/ROADMAP.md`](../ROADMAP.md)).

## Model & Lưu Trữ

- `ai-service/models/MiniFASNetV2.onnx` (~1.7 MB) — có sẵn trong repo (không tự tải).
- `ai-service/models/mask_detector.onnx` (~9.6 MB) — có sẵn trong repo (kiểm tra SHA-256 khi boot).
- InsightFace `buffalo_l` (~300 MB) — tự tải vào Docker volume `insightface-models` (`/root/.insightface/models/buffalo_l`) ở lần chạy đầu. Nếu server **không có Internet**, nạp thủ công bằng `docker cp ./buffalo_l smart-attendance-ai:/root/.insightface/models/`.

## Biến Môi Trường (`ai-service/.env`)

Đồng bộ `AI_SERVICE_API_KEY` giữa `backend/.env` và `ai-service/.env` bằng:

```sh
python scripts/setup_ai_service_key.py
```

Biến tùy chọn: `FAS_ENABLED` (`true`), `FAS_THRESHOLD` (`0.45`), `MASK_DETECTION_ENABLED` (`true`), `ORT_INTRA_OP_NUM_THREADS` (`0`), `UVICORN_WORKERS` (`1`).

## Chạy & Kiểm Thử

```sh
# Chạy Docker đầy đủ (không publish cổng AI ra host)
docker compose up --build -d

# Chạy dev (chỉ mở 127.0.0.1:8000)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service

# Chạy trực tiếp từ ai-service/ (Python 3.10 khuyến nghị; cần C++ build tools cho InsightFace)
pip install -r requirements.txt
uvicorn main:app --env-file .env --reload --host 127.0.0.1 --port 8000

# Unit test (dùng venv riêng với requirements-test.txt; mock InsightFace)
python -m pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

Ba bài test ảnh cá nhân tự động bỏ qua khi không có `ai-service/data/` (bị gitignore). Khi chạy `benchmark.py` / `run_concurrency_benchmark.py`, nạp `AI_SERVICE_API_KEY` qua biến môi trường, tuyệt đối không truyền qua CLI hoặc lưu vào báo cáo.
