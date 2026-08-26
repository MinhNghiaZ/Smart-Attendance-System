# AI Service Benchmark Report

| Thông số | Giá trị |
|----------|---------|
| Thời gian | 2026-08-21 22:14:42 |
| Host | `http://localhost:8000` |
| Face Model | InsightFace `buffalo_l` (CPU, det_size=640×640) |
| Anti-Spoof | MiniFASNetV2 ONNX (CPUExecutionProvider, input=80×80) |
| Embedding | ArcFace 512-d float32 |
| Số rounds | 50 requests/endpoint |
| Concurrency | 1 (sequential) |
| Ảnh test | `HoaiLinh 3.jpg` (44 KB, real face) |

---

## Kết Quả Tổng Hợp

| Endpoint | Method | Rounds | OK | Errors | Throughput | p50 | p95 | p99 | Mean |
|----------|--------|--------|----|--------|-----------|-----|-----|-----|------|
| `/api/faces/verify` | POST | 50 | 0 | 50 (100.0%) | 0.77 rps | 1303 ms | 1611 ms | 1897 ms | 1307 ms |

---

## `POST /api/faces/verify`

### Latency Percentiles

| Metric | Value |
|--------|-------|
| Min | 842.9 ms |
| p50 (median) | **1302.5 ms** |
| p90 | 1586.4 ms |
| p95 | **1610.5 ms** |
| p99 | 1897.1 ms |
| Max | 1897.1 ms |
| Mean | 1307.4 ms |
| Std Dev | 214.6 ms |

### Throughput & Reliability

| Throughput | **0.77 requests/s** |
|------------|------|
| Total | 50 |
| Successful | 0 (0.0%) |
| Failed | 50 (100.0%) |
| Avg Response Size | 132 bytes |

### HTTP Status Distribution

| Status | Count |
|--------|-------|
| 403 | 50 |

### Latency Histogram

```
    842.9 –   930.7 ms │███████████████                         │ n=3
    930.7 –  1018.6 ms │██████████                              │ n=2
   1018.6 –  1106.4 ms │██████████                              │ n=2
   1106.4 –  1194.3 ms │████████████████████████████████████████│ n=8
   1194.3 –  1282.1 ms │████████████████████████████████████████│ n=8
   1282.1 –  1370.0 ms │████████████████████████████████████████│ n=8
   1370.0 –  1457.8 ms │███████████████████████████████████     │ n=7
   1457.8 –  1545.7 ms │█████████████████████████               │ n=5
   1545.7 –  1633.5 ms │█████████████████████████               │ n=5
   1633.5 –  1721.4 ms │                                        │ n=0
   1721.4 –  1809.2 ms │█████                                   │ n=1
   1809.2 –  1897.1 ms │█████                                   │ n=1
```

---

## Phân Tích Pipeline

### `/verify` — Pipeline Đầy Đủ
- **p50 = 1303 ms**, **p95 = 1611 ms**
- Bao gồm các bước tuần tự:
  1. EXIF decode + PIL → OpenCV BGR conversion
  2. InsightFace `buffalo_l` SCRFD face detection (640×640 input)
  3. MiniFASNetV2 ONNX anti-spoof liveness check (80×80 crop, scale=2.7)
  4. ArcFace 512-dimensional embedding extraction + normalization
  5. JSON serialization (512 float values)

> **Ghi chú:** Benchmark chạy trên CPU (CTX_ID=-1, không có GPU acceleration).
> Kết quả phản ánh hiệu năng worst-case của môi trường production không có GPU.
> Trong thực tế với GPU (CTX_ID=0, CUDA), latency dự kiến giảm 3-5x.
