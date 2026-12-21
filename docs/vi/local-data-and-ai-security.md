> 🌐 Ngôn ngữ: [English](../architecture/local-data-and-ai-security.md) | **Tiếng Việt**

# Dữ Liệu Cục Bộ và Ranh Giới Bảo Mật AI Service

## Dữ Liệu Trong Repository

`backups/`, `backend/storage/`, `ai-service/data/`, embedding `.npy`, ảnh `.enc`, ma trận biến đổi (`matrix_*.bin`) và Python bytecode không được Git theo dõi. Các bản sao trên máy được giữ để tiếp tục test; không dùng chúng làm fixture cho bản clone mới. Tạo dữ liệu DB thử nghiệm bằng `npx prisma db seed` từ `backend/` trên DB phát triển. Các test ảnh cá nhân là tùy chọn và được skip khi không có ảnh cục bộ.

Việc bỏ theo dõi chỉ áp dụng cho snapshot tiếp theo. Commit cũ vẫn có thể chứa dữ liệu. Trước khi công khai hoặc cấp quyền truy cập mới, kiểm kê dữ liệu người thật và chọn bản xuất sạch không có lịch sử hoặc quy trình làm sạch lịch sử có phối hợp. Không commit backup, ảnh cá nhân, embedding hoặc khóa bí mật mới.

## Thiết Lập Khóa Backend–AI

1. Tạo `backend/.env` từ `backend/.env.example` và `ai-service/.env` từ `ai-service/.env.example` nếu chưa có.
2. Từ thư mục gốc chạy:

   ```sh
   python scripts/setup_ai_service_key.py
   ```

   Script tạo khóa ngẫu nhiên hoặc dùng lại khóa hợp lệ đã có, đồng bộ vào `backend/.env` và `ai-service/.env`, không in khóa ra màn hình. Nếu hai khóa đã có khác nhau, script dừng mà không thay đổi file.
3. Khởi động lại backend và AI cùng nhau sau khi thay đổi cấu hình.

Backend gửi header `X-AI-Service-Key`; AI xác thực trước khi parse multipart. Không đưa khóa vào frontend hoặc biến `NEXT_PUBLIC_*`. AI từ chối khởi động nếu khóa thiếu/không hợp lệ. `/health` không cần khóa để phục vụ kiểm tra hạ tầng. Chỉ còn `POST /api/faces/verify`; API register/list/recognize/detect/delete cũ đã bỏ. AI không đọc hay ghi embedding trên filesystem. Dữ liệu định danh nằm ở backend/DB.

## Chạy Ứng Dụng & Cô Lập Mạng

- **Docker toàn bộ:** `docker compose up --build -d`. AI không publish cổng host; backend và AI dùng mạng `inference-net` riêng. Mạng vẫn cho phép tải model khi khởi động lần đầu; đây không phải mạng chặn egress.
- **Backend chạy trên host, AI trong Docker:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service`. AI chỉ bind `127.0.0.1:8000`; backend dùng `AI_SERVICE_URL=http://localhost:8000`.
- **AI chạy trực tiếp:** từ `ai-service/`, chạy `uvicorn main:app --env-file .env --reload --host 127.0.0.1 --port 8000`.
- **Benchmark gọi AI trực tiếp:** nạp `AI_SERVICE_API_KEY` vào môi trường tiến trình. Không truyền khóa qua tham số dòng lệnh hoặc lưu vào báo cáo benchmark.

Compose không còn mount thư mục `ai-service/data`. Docker build cũng loại thư mục dữ liệu này khỏi context để ảnh test không bị đóng gói vào image.
