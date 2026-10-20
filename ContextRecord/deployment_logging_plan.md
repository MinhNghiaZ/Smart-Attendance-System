# Kế Hoạch Chuẩn Bị Deploy & Hoàn Thiện Hệ Thống Log/Observability (Bản v4 - Tinh Chỉnh Cuối Cùng)

## Tổng Quan (Goal Description)
Chuẩn bị hệ thống cho triển khai thực tế (production deployment trên VPS), triệt tiêu các rủi ro vận hành hạ tầng (boot race conditions, log overflow, flapping health checks) và xây dựng hệ thống quan sát/truy vết lỗi (end-to-end observability & error tracking) xuyên suốt 3 tầng: **Frontend (Next.js 16)**, **Backend (NestJS 11)**, **AI Service (FastAPI)** và **Infra (Docker Compose)**.

Bản v4 hoàn thiện triệt để tất cả các trường hợp biên kỹ thuật (edge cases) từ 3 vòng phản biện chuyên sâu.

---

## Bảng Quyết Định Kỹ Thuật Chuẩn Hóa (Final Architectural Decisions)

| Hạng mục | Rủi ro phát hiện | Quyết định kỹ thuật chuẩn hóa |
|---|---|---|
| **1. BullMQ Relay: Nhận diện Terminal Failure** | `@OnQueueEvent('failed')` nhận `{ jobId, failedReason }`. BullMQ QueueEvents phát sự kiện ở mỗi lần thử thất bại, nhưng chỉ đưa job vào tập `failed` khi đã cạn retry. | Dùng `const job = await this.queue.getJob(event.jobId)`. Kiểm tra `const state = await job.getState()`.<br>• **Nếu `state !== 'failed'`**: Job đang ở trạng thái `delayed`/`waiting` để retry -> **BỎ QUA**, không phát SSE.<br>• **Nếu `state === 'failed'`**: Job đã cạn retry -> Cập nhật DB `note: '[SYSTEM_ERROR] AI_SERVICE_UNAVAILABLE'` VÀ publish SSE sự kiện `failed` đồng thời trong cùng một hàm. |
| **2. Next.js Standalone Bind IP** | Next.js standalone runner đọc `HOSTNAME` (Docker mặc định là container ID), chỉ bind vào IP container chứ không bind `127.0.0.1`. Khi đó healthcheck `127.0.0.1:3000` sẽ luôn bị `ECONNREFUSED`. | **Thêm `ENV HOSTNAME="0.0.0.0"`** vào Stage 3 (Runner) của `frontend/Dockerfile`. Đảm bảo Next server lắng nghe trên mọi interfaces bao gồm loopback IPv4. |
| **3. An toàn `crypto.timingSafeEqual`** | `timingSafeEqual` ném `RangeError` (gây 500) nếu hai buffer khác độ dài; nếu secret chưa cấu hình thì so sánh rỗng có thể bị bypass. | • Nếu `HEALTH_CHECK_SECRET` chưa cấu hình trong env: Luôn trả bản tóm tắt `{ status: "ok" \| "degraded" }`, không kiểm tra key.<br>• **Băm SHA-256 trước khi so sánh**: Luôn hash cả secret và key client gửi thành 2 buffer SHA-256 (32 bytes) -> triệt tiêu nguy cơ khác độ dài, bảo vệ constant-time 100%. |
| **4. Bảo vệ Tải cho `/health/ready`** | Mỗi lần gọi `/health/ready` sẽ query DB, ping Redis, gửi HTTP sang AI. Kẻ xấu có thể spam endpoint này để khuếch đại tải (amplification attack). | • Gắn `@SkipThrottle()` để không bị ThrottlerGuard chặn nhầm.<br>• **In-memory Cache 3 giây**: Lưu kết quả kiểm tra trong 3 giây. Mọi request trong 3s này nhận kết quả tức thì từ RAM, không chạm vào DB/Redis/AI. |
| **5. Nhận diện Client IP qua Reverse Proxy** | Next rewrite hoặc Nginx đóng vai trò proxy làm `req.ip` thành IP proxy. Điều này làm hỏng Tầng 1 kiểm tra IP khuôn viên trường và sai IP trong log. | Cấu hình `expressApp.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal'])`. Express sẽ duyệt ngược chuỗi `X-Forwarded-For` qua các dải IP nội bộ để tìm ra đúng IP thật của Client. |
| **6. Phân loại mã lỗi AI Service toàn diện** | Không chỉ 400/403, FastAPI còn trả 422 (Unprocessable Entity) hoặc 413 (Payload Too Large). | Trong `ai-client.service.ts`:<br>• **Mọi mã 4xx** (400, 403, 413, 422) là lỗi dữ liệu/nghiệp vụ: Ném ngoại lệ nghiệp vụ (`NoFace`, `Spoof`, `AiValidationException`), `AttendanceProcessor` bắt và trả kết quả hard-fail -> **KHÔNG RETRY**.<br>• **5xx, Timeout, ECONNREFUSED**: Ném `AiServiceUnavailableException` -> **CHO PHÉP BULLMQ RETRY 3 LẦN**. |
| **7. Trạng thái DB thống nhất** | Sự không nhất quán giữa `absent` và `pending` khi thất bại. | **Quy tắc thống nhất theo chính sách EIU**: Mọi trường hợp hệ thống tự động từ chối (IP sai, GPS ngoài vùng, khuôn mặt không khớp, lỗi hệ thống cạn retry) đều ghi nhận `status: AttendanceStatus.pending` kèm `note: '[AUTO] <LÝ_DO>'` hoặc `'[SYSTEM_ERROR] <LÝ_DO>'`. Điều này cho phép Giảng viên kiểm tra và can thiệp thủ công (manual override), không đánh rớt sinh viên oan. |
| **8. Tương thích NestJS 11 Middleware** | NestJS 11 sử dụng `path-to-regexp` v8 mới, cấu hình `forRoutes('*')` có thể gây lỗi cú pháp route. | Áp dụng chuẩn NestJS 11: `forRoutes({ path: '(.*)', method: RequestMethod.ALL })`. |
| **9. AI Service Exception Handler & Context** | Handler của FastAPI chạy ngoài middleware có thể mất `contextvars`. | Trong exception handler: Đọc `request.headers.get("X-Request-Id")` trực tiếp. Trong middleware: bọc `try ... finally: request_id_ctx.reset(token)`. Logging filter tiêm `request_id` cho các log nghiệp vụ bên trong route. |
| **10. An toàn Khởi động lại (Seed Idempotency)** | Sợ container restart chạy lại seed làm trùng dữ liệu hoặc reset password admin. | Đã xác nhận: `docker-entrypoint.sh` kiểm tra `SELECT COUNT(*) FROM "user"` trước khi seed. Nếu đã có dữ liệu, seed được **bỏ qua hoàn toàn**. |
| **11. Bảo tồn Healthcheck trong Docker Compose** | Đảm bảo `db` và `redis` không bị mất healthcheck khi sửa compose. | Giữ nguyên và xác nhận đầy đủ `pg_isready` (db) và `redis-cli ping` (redis) trong compose file. |
| **12. Runbook & Grep Context** | Log stack trace của NestJS có nhiều dòng, `grep req_xxx` thông thường chỉ ra dòng đầu. | Trong runbook ghi rõ cú pháp: `grep -A 20 "req_xxx"` (Linux) và `Select-String -Context 0,20 "req_xxx"` (PowerShell). Cảnh báo rõ quyền root khi mount `docker.sock` nếu dùng `autoheal`. |

---

## Kiến Trúc Luồng Bắt Lỗi & Xử Lý Sự Cố (Complete Flow)

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client (PWA/Web)
    participant Next as Next.js Standalone
    participant Nest as NestJS API Gateway
    participant Redis as Redis (BullMQ & Pub/Sub)
    participant Worker as BullMQ Worker
    participant AI as AI Service (FastAPI)
    participant DB as PostgreSQL 18

    Client->>Next: POST /api/attendance/check-in
    Next->>Nest: Chuyển tiếp request tới http://backend:3001/attendance/check-in
    Note over Nest: RequestIdMiddleware: gán/validate req_xxx<br/>HttpLogger: Ghi log [HTTP] POST /attendance/check-in (path only, KHÔNG query, KHÔNG body)
    Nest->>Redis: Enqueue Job (gắn requestId: req_xxx)
    Nest-->>Client: 202 Accepted { jobId, queue, status: "queued", requestId: "req_xxx" }

    Worker->>Redis: Nhận job xử lý
    Note over Worker: AttendanceProcessor log [Job ID | req_xxx]

    alt Tầng 1 (IP) hoặc Tầng 2 (GPS) vi phạm
        Note over Worker: Hard Fail: Cập nhật status pending, note: [AUTO] IP_NOT_ALLOWED / OUT_OF_RANGE.<br/>Return kết quả bình thường (KHÔNG throw, KHÔNG retry)
        Worker->>DB: UPDATE attendance
        Worker-->>Redis: Job completed -> EventRelay publish SSE (status: pending)
    else Tầng 3: Nhận diện khuôn mặt (AI Service)
        Worker->>AI: POST /api/faces/verify kèm Header X-Request-Id: req_xxx
        alt AI trả 4xx (400 NO_FACE, 403 SPOOF, 422 VALIDATION)
            AI-->>Worker: HTTP 4xx
            Note over Worker: Lỗi dữ liệu/nghiệp vụ -> Bắt lỗi, KHÔNG throw ra BullMQ, KHÔNG retry!<br/>Cập nhật DB (status: pending, note: [AUTO] ...) & return kết quả
            Worker->>DB: UPDATE attendance & attendance_details
            Worker-->>Redis: Job completed -> EventRelay publish SSE
        else AI Service sập / timeout / 503 (Đang nạp model)
            AI-->>Worker: HTTP 5xx hoặc Network Error
            Note over Worker: Ném AiServiceUnavailableException<br/>BullMQ kích hoạt retry (Tối đa 3 lần)
            Note over Redis: QueueEvents phát failed: EventRelay kiểm tra job.getState() !== 'failed' -> BỎ QUA, KHÔNG phát SSE!
            alt Sau 3 lần retry vẫn thất bại (job.getState() === 'failed')
                Note over Redis: BullMQ chuyển job sang trạng thái FAILED cuối cùng
                Redis-->>Nest: EventRelay phát hiện state === 'failed':<br/>1. UPDATE DB: status pending, note: [SYSTEM_ERROR] AI_SERVICE_UNAVAILABLE<br/>2. Publish SSE terminal: status 'failed'
                Nest-->>Client: SSE push: { status: 'failed', failureReason: 'AI_SERVICE_UNAVAILABLE' }
            end
        else AI Service thành công (200 OK)
            AI-->>Worker: 200 OK (embedding + liveness)
            Worker->>DB: So khớp vector pgvector & cập nhật status: present / late
            Worker-->>Redis: Job completed -> EventRelay publish SSE
            Redis-->>Nest: Channel smart-attendance:attendance:events
            Nest-->>Client: SSE push: { status: 'present', attendanceId: '...' }
        end
    end
```

---

## Chi Tiết Thay Đổi Kỹ Thuật (Proposed Changes)

### 1. Hạ Tầng & Docker

#### [MODIFY] `frontend/Dockerfile`
- Trong Stage 3 (Runner), thêm:
  ```dockerfile
  ENV HOSTNAME="0.0.0.0"
  ```
  (Đảm bảo Next.js standalone lắng nghe trên mọi card mạng, cho phép healthcheck kết nối tới `127.0.0.1:3000`).

#### [MODIFY] `docker-compose.yml`
- Giữ nguyên `healthcheck` hiện hữu của `db` (`pg_isready`) và `redis` (`redis-cli ping`).
- **AI Service**:
  - `healthcheck`: Dùng `127.0.0.1:8000/health`, timeout 2s, `start_period: 60s`.
  - `logging`: Thêm `json-file` (`max-size: 50m`, `max-file: 5`).
- **Backend**:
  - `depends_on`:
    ```yaml
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    ```
  - `healthcheck`: Dùng `127.0.0.1:3001/health/live`, timeout 2s, `start_period: 90s`.
  - `logging`: Thêm `json-file` (`max-size: 50m`, `max-file: 5`).
- **Frontend**:
  - `depends_on`:
    ```yaml
    depends_on:
      backend:
        condition: service_healthy
    ```
  - `healthcheck`: Dùng `127.0.0.1:3000`, timeout 2s, `start_period: 20s`.
  - `logging`: Thêm `json-file` (`max-size: 50m`, `max-file: 5`).
- **DB & Redis**: Thêm cùng khối `logging` (`max-size: 50m`, `max-file: 5`).

---

### 2. Backend (NestJS 11) Observability

#### [MODIFY] `backend/src/common/types/express.d.ts`
- Thêm `id?: string;` vào interface `Express.Request`.

#### [MODIFY] `backend/src/main.ts`
- Cập nhật trust proxy hỗ trợ nhiều hop mạng nội bộ:
  ```ts
  expressApp.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
  ```
- Cập nhật CORS: thêm `exposedHeaders: ['X-Request-Id']`.

#### [NEW] `backend/src/common/middleware/request-id.middleware.ts`
- Validate header `X-Request-Id` nếu có (regex `^[a-zA-Z0-9_\-]{8,64}$`), nếu không hợp lệ hoặc thiếu thì sinh mới: `req_${crypto.randomUUID()}`.
- Gán `req.id = requestId` và đặt header phản hồi `res.setHeader('X-Request-Id', requestId)`.

#### [NEW] `backend/src/common/middleware/http-logger.middleware.ts`
- Bỏ qua hoàn toàn các route bắt đầu bằng `/health`.
- Chỉ log `req.path` (loại bỏ query string để không lộ JWT token).
- Tuyệt đối không đọc hay log `req.body`.
- Format log: `[HTTP] ${method} ${req.path} ${statusCode} - ${latency}ms - IP: ${req.ip} [${req.id}]`.

#### [MODIFY] `backend/src/app.module.ts`
- Đăng ký middleware bằng chuẩn NestJS 11:
  ```ts
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestIdMiddleware, HttpLoggerMiddleware)
      .forRoutes({ path: '(.*)', method: RequestMethod.ALL });
  }
  ```

#### [MODIFY] `backend/src/common/filters/http-exception.filter.ts`
- Đổi từ `console.error` sang NestJS `Logger`.
- Bổ sung `requestId: req.id` vào JSON response của mọi exception.
- Khi log lỗi 500: Ghi `[${req.id}] ${method} ${req.path} 500 - IP: ${req.ip} - User: ${userSub} - Error: ${message}` kèm stack trace (không in body).

#### [NEW] `backend/src/health/health.controller.ts` & `backend/src/health/health.module.ts`
- Gắn `@SkipThrottle()` trên controller.
- `@Public() @Get('health/live')`: Trả về HTTP 200 `{ status: "ok" }`.
- `@Public() @Get('health/ready')`:
  - Cơ chế cache 3s trong bộ nhớ: nếu cache chưa hết hạn, trả ngay kết quả trước đó.
  - Kiểm tra DB: `$queryRaw SELECT 1` (timeout 2000ms).
  - Kiểm tra Redis: `redis.ping()` (timeout 1500ms).
  - Kiểm tra Storage: `fs.promises.access(..., W_OK | R_OK)` (không ghi file).
  - Kiểm tra AI Service: HTTP GET `/health` (timeout 1500ms).
  - Xác thực bảo mật:
    - Nếu env `HEALTH_CHECK_SECRET` chưa cấu hình: Luôn trả bản tóm tắt `{ status: "ok" | "degraded" | "down" }`.
    - Nếu có env `HEALTH_CHECK_SECRET`: Băm SHA-256 cả secret lẫn header `x-health-key`, so sánh bằng `crypto.timingSafeEqual`. Nếu khớp, trả chi tiết latency và info từng sub-service; nếu không khớp, chỉ trả bản tóm tắt.

#### [MODIFY] `backend/src/attendance/types/attendance-job.types.ts`
- Bổ sung `requestId?: string;` vào interface `AttendanceSubmissionJobData` và `AttendanceQueuedResponse`.

#### [MODIFY] `backend/src/attendance/attendance.controller.ts`
- Tại route `POST check-in`: Lấy `req.id` truyền vào `attendanceService.enqueueCheckIn(studentId, dto, ipAddress, req.id)`.

#### [MODIFY] `backend/src/attendance/attendance.service.ts`
- Nhận `requestId` và trả về trong response 202 của `enqueueCheckIn`.

#### [MODIFY] `backend/src/attendance/attendance.processor.ts`
- Ghi log có tiền tố: `[Job ${job.id} | Req ${job.data.requestId ?? 'n/a'}]`.
- Truyền `job.data.requestId` khi gọi `aiClient.verifyFace(req, job.data.requestId)`.

#### [MODIFY] `backend/src/ai-client/ai-client.service.ts`
- Truyền header `X-Request-Id: requestId` khi gọi `POST /api/faces/verify`.
- Bổ sung xử lý mã 422 và 413 ném `AiValidationException` (lỗi 4xx, không retry). Chỉ 5xx, timeout, ECONNREFUSED mới ném `AiServiceUnavailableException`.

#### [MODIFY] `backend/src/attendance/live/attendance-event.relay.ts`
- Trong listener `@OnQueueEvent('failed')`:
  - Lấy job: `const job = await this.queue.getJob(event.jobId);`
  - Kiểm tra trạng thái: `const state = await job.getState(); if (state !== 'failed') return;`
  - Cập nhật DB: `status: AttendanceStatus.pending, note: '[SYSTEM_ERROR] AI_SERVICE_UNAVAILABLE'`.
  - Publish SSE sự kiện `failed` sang Redis channel.

---

### 3. AI Service (FastAPI) Observability

#### [MODIFY] `ai-service/app/face_engine.py` & `antispoof_engine.py`
- Thêm hàm `is_ready() -> bool` trả về `_engine is not None`.

#### [MODIFY] `ai-service/main.py`
- Cấu hình Python `logging` tích hợp `contextvars` (`request_id_ctx`):
  - Middleware đọc header `X-Request-Id`, validate regex `^[a-zA-Z0-9_\-]{8,64}$`, set vào contextvar và luôn `reset(token)` trong block `finally`.
  - Logging filter tự động tiêm `record.request_id` vào mọi log line: `[%(asctime)s] [%(levelname)s] [%(request_id)s] [%(name)s]: %(message)s`.
- Cập nhật `/health`: Kiểm tra `face_engine.is_ready()` và `antispoof_engine.is_ready()`, trả 503 nếu chưa sẵn sàng.
- Exception handlers:
  - Giữ nguyên `HTTPException` (400, 403, 422) cho domain errors.
  - Exception handler toàn cục đọc `request.headers.get("X-Request-Id")` trực tiếp, ghi log stack trace kèm metadata ảnh (bytes, filename), trả về 500 `{ "detail": { "message": "Internal AI inference error", "error_code": "INFERENCE_ERROR" } }`.

---

### 4. Frontend (Next.js 16) Observability

#### [NEW] `frontend/src/app/(desktop)/lecturer/error.tsx`
- Bổ sung error boundary cho Giảng viên đồng bộ với Admin/Student.

#### [NEW] `frontend/src/app/error.tsx`
- Bổ sung error boundary toàn cục cấp root app.

#### [MODIFY] `frontend/src/lib/api-client.ts` & `frontend/src/lib/errors.ts`
- Trích xuất `requestId` từ header `x-request-id` hoặc body `error.requestId` lưu vào `ApiError`.

---

### 5. Công Cụ Vận Hành (Ops Scripts & Runbook)

#### [NEW] `scripts/check-system-health.sh`
- POSIX Bash script cho VPS Linux:
  - Kiểm tra container status `docker compose ps`.
  - Gọi `/health/live` và `/health/ready` qua `curl`.
  - Trích xuất 30 dòng log lỗi gần nhất kèm context: `docker compose logs --tail=50 | grep -i -E "error|exception|fail"`.

#### [NEW] `scripts/check-system-health.ps1`
- PowerShell script tương đương cho môi trường dev Windows.

#### [NEW] `docs/deployment/incident_logging_runbook.md`
- Hướng dẫn tra cứu log theo `requestId`: `docker compose logs backend | grep -A 20 "req_xxx"`.
- Hướng dẫn cấu hình container `autoheal` (kèm cảnh báo bảo mật khi mount `docker.sock`).

---

## Kế Hoạch Xác Minh Toàn Diện (Verification Plan)

### Automated Unit Tests
1. **Backend Unit Tests** (`npm test`):
   - Đảm bảo 100% test suites hiện tại (33 suites, 336 tests) tiếp tục PASS.
   - Thêm unit test cho `RequestIdMiddleware`: sinh mới, validate, loại bỏ ký tự độc hại.
   - Thêm unit test cho `HttpLoggerMiddleware`: bỏ qua healthcheck, cắt bỏ query string (không lộ token).
   - Thêm unit test cho `HealthController`: kiểm tra live (200), kiểm tra ready khi secret chưa cấu hình, khi secret sai, khi secret đúng, kiểm tra cache 3s.
   - Thêm unit test cho `AttendanceEventRelay`: kiểm tra logic bỏ qua khi job chưa ở trạng thái `failed`, và xử lý khi job đã `failed`.

### Fault Injection & Manual Integration Tests
1. **Kiểm tra Cold Boot (Sạch)**:
   - Chạy `docker compose down -v` -> `docker compose up --build -d`.
   - Xác nhận Frontend đợi Backend healthy xong mới nhận traffic -> Không còn lỗi `ECONNREFUSED`.
   - Xác nhận Frontend container healthcheck `127.0.0.1:3000` chuyển sang `(healthy)` nhờ `ENV HOSTNAME="0.0.0.0"`.
2. **Kiểm tra Liveness vs Readiness khi DB/Redis chết**:
   - Tạm dừng DB: `docker compose stop db`.
   - `curl http://127.0.0.1:3001/health/ready` -> Trả về HTTP 503.
   - `curl http://127.0.0.1:3001/health/live` -> Vẫn trả về HTTP 200 (Container không bị đánh unhealthy liên tục).
   - Bật lại DB: `docker compose start db`.
3. **Kiểm tra Luồng Cạn Retry & DB State với Redis thật**:
   - Tạm dừng AI Service: `docker compose stop ai-service`.
   - Submit điểm danh: Xác nhận BullMQ retry 3 lần; SSE chỉ phát sự kiện failed ở lần thứ 3; DB cập nhật `[SYSTEM_ERROR] AI_SERVICE_UNAVAILABLE`.
   - Bật lại AI Service: `docker compose start ai-service`.
4. **Kiểm tra Lỗi Nghiệp Vụ & Dữ Liệu (400/403/422)**:
   - Gửi ảnh không có mặt hoặc gửi payload sai kiểu -> Xác nhận xử lý đúng 1 lần duy nhất, KHÔNG retry.
5. **Kiểm tra An Toàn Khóa `X-Health-Key`**:
   - Gọi `/health/ready` không key -> Nhận bản tóm tắt, không lộ hạ tầng.
   - Gọi `/health/ready` với key sai độ dài -> Không bị ném lỗi 500, trả bản tóm tắt an toàn.
   - Gọi `/health/ready` có key đúng -> Nhận đầy đủ chi tiết.
6. **Kiểm tra Che Giấu Query Token**:
   - Gọi endpoint SSE kèm query token -> Kiểm tra log backend xác nhận token không xuất hiện trong file log.
7. **Kiểm tra Client IP qua Next Proxy**:
   - Gọi qua Next.js rewrite -> Xác nhận `req.ip` được gán chính xác IP client thực tế nhờ cấu hình trust proxy dải mạng private.
