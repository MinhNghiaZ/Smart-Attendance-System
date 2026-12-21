> 🌐 Ngôn ngữ: [English](../ROADMAP.md) | **Tiếng Việt**

# Lộ Trình Phát Triển & Nghiên Cứu Phase 2

Danh sách ưu tiên tiếp nối dành cho nhóm sinh viên EIU kế thừa **Smart Attendance System v1.0**. Mọi nhánh đều xuất phát từ số liệu đo đạc và bài học thực tế của 4 buổi pilot tại trường.

---

## Tổng Quan Ưu Tiên

| Nhánh | Mức ưu tiên | Phạm vi | Mục tiêu chính |
| --- | --- | --- | --- |
| **Nhánh 1** | **P0 (Làm ngay)** | Zero-Trust, cấu hình & self-host tài nguyên | Đóng cổng host dư thừa, siết proxy IP, self-host MediaPipe WASM, thêm API/UI cho `system_configurations` |
| **Nhánh 2** | **P1 (Bảo mật lõi)** | Mẫu sinh trắc có thể thu hồi theo từng user (`matrix_version = 2`) | Đạt unlinkability & thu hồi đơn lẻ chuẩn ISO/IEC 24745 bằng FWHT 3 lớp (HKDF-SHA256) |
| **Nhánh 3** | **P1 (Hiệu năng AI)** | Tối ưu AI cho 2 vCPU & chống lóa kính (PAD) | Static INT8 (QDQ) pha trộn, `DET_SIZE` theo crop, xử lý lóa CLAHE, đánh giá ISO/IEC 30107-3 |
| **Nhánh 4** | **P2 (Tích hợp EIU)** | Tích hợp hệ thống trường & chất lượng CI | Đồng bộ Moodle/SIS, cảnh báo nguy cơ cấm thi, kiểm tra chồng lấn phòng tầng khác, CI E2E DB thật |

---

## Nhánh 1 — P0: Zero-Trust & Siết Vận Hành

1. **Tạo `docker-compose.prod.yml`:** Bỏ publish cổng `3001`, `5432`, `6379` ra host; bind `frontend` ở `127.0.0.1:3000:3000` sau Nginx/Cloudflare.
2. **Xác thực proxy đáng tin cậy trong `getClientIp()`:** Chỉ chấp nhận `CF-Connecting-IP` / `X-Forwarded-For` khi request đến từ dải IP proxy đã cấu hình (`backend/src/common/utils/client-ip.util.ts`).
3. **Self-host MediaPipe BlazeFace & siết CSP:** Lưu WASM/model tại `frontend/public/` thay vì gọi CDN ngoài; bật CSP chặt chẽ.
4. **API & UI cấu hình hệ thống:** Xây dựng controller/UI Admin cho `system_configurations` (kèm xóa cache Redis `config:face_recognition.min_confidence` khi cập nhật).

## Nhánh 2 — P1: Mẫu Sinh Trắc Có Thể Thu Hồi (`matrix_version = 2`)

### Hạn chế ở v1.0
`OrthogonalTransformService` hiện dùng **1 ma trận trực giao toàn cục** `matrix_v1.bin` cho tất cả sinh viên, nên chưa hỗ trợ thu hồi khóa riêng từng người hoặc chống liên kết chéo giữa hai ứng dụng (ISO/IEC 24745).

### Giải pháp đề xuất: FWHT ngẫu nhiên 3 lớp (HKDF-SHA256)
Với mỗi sinh viên `u`, dẫn xuất khóa riêng từ `HKDF-SHA256(master_secret, user_id || salt || version=2)` và áp dụng:

$$M_u = P_u \, D_3 \, H \, D_2 \, H \, D_1$$

trong đó `H` là biến đổi Walsh-Hadamard chuẩn hóa ($O(d \log d)$, không tốn 2 MB/người), $D_1, D_2, D_3$ là ma trận dấu $\pm 1$, $P_u$ là hoán vị ngẫu nhiên.

**Tính chất toán học đã kiểm chứng (300 phép thử 512 chiều):**
- **Sai số cosine 1:1:** `~2.22e-16` (bảo toàn gần như tuyệt đối).
- **Khác biệt với vector gốc:** $\cos(x, M_u x)$ trung bình **`+0.0001`**, độ lệch chuẩn **`0.0441`**.
- **Không liên kết chéo khi đổi khóa:** $\cos(M_1 x, M_2 x)$ trung bình **`-0.0019`**, độ lệch chuẩn **`0.0431`**.
- **Tương thích DB sẵn có:** Dùng trực tiếp cột `student_profile.matrix_version` (`1 → 2`) để di trú không downtime.

> [!CAUTION]
> **Cạm bẫy cần tránh:** Không dùng ít phép phản xạ Householder (ví dụ $k = 8$) trong $\mathbb{R}^{512}$, vì nó để lại không gian con 504 chiều bất biến ($\cos(x, M_u x) \approx 0.9698$, $\cos(M_1 x, M_2 x) \approx 0.9391$), gần như không có tính ẩn danh chéo.

## Nhánh 3 — P1: Tối Ưu AI Trên 2 vCPU & PAD Chống Lóa

1. **Lượng tử hóa Mixed-Precision Static INT8 (QDQ):** Lượng tử hóa `SCRFD` và `ArcFace` dùng tập ảnh hiệu chuẩn đại diện trên **x86-64 SIMD (`AVX2` / `AVX-VNNI` qua ONNX Runtime MLAS)** — cần kiểm tra `lscpu` trên server thật trước khi công bố hỗ trợ VNNI. Giữ `MiniFASNetV2.onnx` ở **FP32** nếu INT8 làm xấu `ACER`.
2. **Tối ưu `DET_SIZE` & số luồng:** Thử giảm `DET_SIZE` từ `(640, 640)` xuống `(320, 320)` cho ảnh đã cắt vuông 1:1 từ client; benchmark `ORT_INTRA_OP_NUM_THREADS` và `UVICORN_WORKERS` trực tiếp trên VM 2 vCPU (`cit-sas`).
3. **Chống lóa kính & đánh giá ISO/IEC 30107-3:** Thử tiền xử lý CLAHE/gamma để giảm lóa kính mắt; đo chuẩn `APCER`, `BPCER`, `ACER` trên ảnh in, phát lại màn hình, kính cận và ánh sáng yếu; cân nhắc thêm challenge-response liveness (chớp mắt / quay nhẹ đầu) chống đổi tên camera ảo và deepfake thời gian thực.

## Nhánh 4 — P2: Tích Hợp Nhà Trường & Nâng Chuẩn CI

- **Đồng bộ Moodle / SIS:** Tự động kéo danh sách lớp và đẩy điểm chuyên cần.
- **Cảnh báo sớm nguy cơ vắng quá quy định:** Thông báo email/dashboard khi tỷ lệ vắng tiệm cận ngưỡng cấm thi.
- **Kiểm tra GPS phòng sát nhau / nhiều tầng:** Đo đạc và ghi nhận giới hạn GPS theo độ cao tầng lầu.
- **Nâng cấp GitHub Actions CI:** Thêm service container PG 18 + Redis 7 để chạy `backend/npm run test:e2e`, ESLint toàn repo và strict TypeScript.
- **Xuất snapshot sạch:** Nếu muốn mở public GitHub, rà soát lịch sử commit cũ và tạo snapshot sạch không chứa dữ liệu test lịch sử.
