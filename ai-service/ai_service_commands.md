# AI service: chạy và kiểm thử

AI chỉ xử lý liveness và trích xuất embedding. Backend quản lý danh tính, lưu trữ
và so sánh khuôn mặt. Các API register/recognize/detect/list/delete thử nghiệm đã bỏ.

## Thiết lập từ thư mục root

Tạo `backend/.env` từ file mẫu nếu chưa có, sau đó chạy:

```sh
python scripts/setup_ai_service_key.py
```

Script đồng bộ khóa backend–AI vào hai file `.env` bị Git ignore. Không đưa khóa
vào frontend, Git hoặc báo cáo. Thiếu khóa hợp lệ sẽ khiến service dừng khởi động.

## Docker

Triển khai đầy đủ:

```sh
docker compose up --build -d
```

Backend chạy trên host, AI trong Docker:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service
```

Chế độ dev mở `127.0.0.1:8000`; bản deploy không publish cổng AI.

## Chạy trực tiếp từ ai-service/

Dùng Python 3.10 và môi trường ảo, cài `pip install -r requirements.txt`.
InsightFace cần trình biên dịch C++ khi cài từ source. Model MiniFASNetV2 và mask
phải có trong `models/` theo cấu hình của ứng dụng.

```sh
uvicorn main:app --env-file .env --reload --host 127.0.0.1 --port 8000
```

`GET /health` không cần khóa. `POST /api/faces/verify` nhận multipart field `file`,
tối đa 5 MB, yêu cầu header `X-AI-Service-Key` do backend thêm. Trình duyệt không
được gọi AI trực tiếp. Swagger `/docs` chỉ hữu ích trên localhost/mạng nội bộ;
client gọi verify vẫn phải gửi header xác thực.

## Tests và benchmark

```sh
python -B -m unittest discover -s tests
```

Test API dùng mock cho InsightFace; một số test engine chạy ONNX thật. Test ảnh
cá nhân trong `data/` là tùy chọn và skip trên clone không có dữ liệu cục bộ.
Benchmark chỉ gọi verify; cần nạp `AI_SERVICE_API_KEY` vào môi trường trước khi
chạy `benchmark.py` hoặc `run_concurrency_benchmark.py`. Báo cáo không chứa khóa.

Chi tiết: [Dữ liệu cục bộ và bảo mật AI](../docs/architecture/local-data-and-ai-security.md).
