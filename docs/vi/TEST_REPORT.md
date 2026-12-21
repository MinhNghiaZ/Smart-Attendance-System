> 🌐 Ngôn ngữ: [English](../testing/TEST_REPORT.md) | **Tiếng Việt**

# Báo Cáo Kiểm Thử, Benchmark & Pilot Thực Tế

Tổng hợp số liệu kiểm thử, hiệu năng, mô phỏng và pilot thực tế đã kiểm chứng của **Smart Attendance System v1.0**.
*(Các báo cáo benchmark cũ tháng 8/2026 đã chuyển vào [`docs/archive/benchmarks/`](../archive/README.md) và không được trích dẫn làm số liệu hiện hành.)*

---

## 1. Bộ Kiểm Thử Tự Động (Mốc HEAD)

| Tầng | Framework / Phạm vi | Kết quả | Chỉ số / Ghi chú |
| --- | --- | --- | --- |
| **Backend Unit** | Jest (`backend/src/**/*.spec.ts`) | **`555` PASS** | Độ phủ dòng `83.48%` |
| **Backend E2E / Integration** | Supertest + PostgreSQL 18 + Redis 7 thật | **`72` PASS** | Auth rotation, RBAC, IDOR, PostGIS, pgvector, UUIDv7, khiếu nại |
| **Frontend Unit & Hooks** | Vitest + React Testing Library | **`115` PASS** | Mã lỗi VI/EN, validator, hàng đợi refresh, camera guard, retry GPS |
| **AI Service Unit** | Python `unittest` (`ai-service/tests/`) | **`28` specs** | Hợp đồng API, `X-AI-Service-Key`, mask, orientation, ONNX *(3 test ảnh nội bộ skip khi thiếu `ai-service/data/`)* |
| **Tổng test tự động lõi** | **4 bộ** | **`770` test** | Chạy trên CI trừ E2E cần DB thật |
| **Playwright CI Visual/Camera** | Chrome (`e2e/checkin-result.visual.spec.ts`, `e2e/checkin-camera.visual.spec.ts`) | **`26` test case** | Không cần DB/AI/camera thật; lưu artifact 7 ngày |
| **Playwright Full Roles E2E** | Chrome (`e2e/full-roles-ui.spec.ts`) | **23 màn hình / 3 role** | Cần backend chạy thật + DB đã seed |

> **Lưu ý lịch sử:** Module kiểm tra kính râm (`SUNGLASSES_DETECTED`) đã gỡ bỏ ngày **18/11/2026** sau buổi pilot thứ 3.

## 2. Kiểm Thử Tải HTTP & Chống Brute-Force (`tests/load/load-test.mjs`)

**Tổng cộng `1,150` request đồng thời — `0.00%` lỗi HTTP 5xx.**

| Kịch bản | Request | Concurrency | Thông lượng | p50 | p95 | 5xx | Kết quả |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| 1. Cao điểm đầu giờ (Dashboard 3 role) | `200` | `50` | `159.2 req/s` | `231.72 ms` | `545.83 ms` | `0.00%` | `200 OK: 200` |
| 2. Lịch sử, Thời khóa biểu & Phòng học | `300` | `100` | `181.9 req/s` | `475.45 ms` | `1,044.78 ms` | `0.00%` | `200 OK: 300` |
| 3. Đỉnh tải hỗn hợp (BE + PostGIS + AI Health) | `500` | `150` | `239.3 req/s` | `416.84 ms` | `1,734.79 ms` | `0.00%` | `200 OK: 500` |
| 4. Burst 1 IP / Rate-Limiter | `150` | `150` | `337.2 req/s` | `398.73 ms` | `411.34 ms` | `0.00%` | `200 OK: 100`, **`429: 50`** |

## 3. Benchmark Cơ Sở Dữ Liệu (PostgreSQL 18)

- **PostGIS `ST_DWithin` (geography, 100 vòng lặp):** trung vị **`1.28 ms`**, p95 `3.05 ms` (EXPLAIN execution `0.044 ms`).
- **pgvector HNSW (`m=16, ef_construction=64`, 512-d cosine `<=>`):** `1,000` vector **`1.38 ms`**, `5,000` vector **`3.31 ms`**, `10,000` vector **`4.33 ms`** (p50).

## 4. Hiệu Năng AI Sau Tối Ưu & BullMQ Ingestion

Đo sau khi tinh gọn `buffalo_l` (`allowed_modules=["detection", "recognition"]`) và dùng `run_in_threadpool` (`N = 30` / mức, host CPU 12 luồng):

| Concurrency (`C`) | Thông lượng (`req/s`) | Trung vị (`p50`) | Ghi chú |
| :---: | :---: | :---: | --- |
| `C = 1` | **`1.34 req/s`** | `728 ms` | Mốc cũ trước tối ưu: `~1.0 req/s` |
| `C = 2` | **`2.38 req/s`** | `830 ms` | Song song qua threadpool |
| `C = 4` | **`3.92 req/s`** | `997 ms` | Tăng gần tuyến tính theo CPU |
| `C = 8` | **`5.29 req/s`** | `1,327 ms` | Thông lượng đỉnh trên host 12 luồng |

**BullMQ HTTP `202 Accepted` (`POST /attendance/check-in`):** Tại **`C = 50`** sinh viên đồng thời, độ trễ tiếp nhận trung vị **`251 ms`** (`179.9 req/s`).

> **Quan trọng:** Số liệu AI trên đo trên **host CPU 12 luồng**, không phải VM 2 vCPU `cit-sas`. Cần đo lại trực tiếp trên VM production nếu muốn tính tải thực tế (xem [`docs/vi/ROADMAP.md`](ROADMAP.md) Nhánh 3).

## 5. Mô Phỏng Full-AI 600 Sinh Viên (10/12/2026)

Báo cáo chi tiết: [`LIVE_SIMULATION_REPORT.md`](LIVE_SIMULATION_REPORT.md).
- `600` khuôn mặt khác nhau / `4` lớp × `150` SV, `1,846` HTTP request, **`1,220` lượt suy luận AI thật**, **`423.28 s` (`7 phút 3.3 giây`)**, HTTP 202 `p50 = 73 ms`, **`0` lỗi 5xx**.

## 6. Pilot Thực Tế 4 Buổi Tại EIU

Thực hiện trên 2 lớp thật (`63 + 34 = 97` lượt ghi danh):
- `156` lượt sinh viên đi học; **`375` lượt chụp xác minh Lớp 3**.
- Tỷ lệ tự điểm danh web: **`85.4%` → `92.9%`** (Buổi 1 → Buổi 4).
- Số lần chụp / 1 lần đạt Lớp 3: **`3.69×` → `1.58×`**.
- GPS: **`93.93%`** nằm trong bán kính `50 m` (trung vị **`4.56 m`**).
- Chống gian lận (Buổi 4): Ca điểm danh từ xa ngoài trường bị chặn ngay ở Lớp 1 (`IP_NOT_ALLOWED`).
