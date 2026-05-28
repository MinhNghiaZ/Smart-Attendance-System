# Implementation Plan: Anti-Spoofing (AI Service Only)

**Ngày:** 2026-05-25  
**Phạm vi:** Chỉ `ai-service/` — Không đụng FE hay BE  
**Mục tiêu:** Tích hợp MiniFASNetV2SE vào pipeline hiện tại để test anti-spoofing trên Docker  
**Tham khảo:** [fas_research.md](./fas_research.md)

---

## 1. Tổng quan thay đổi

```
ai-service/
├── models/                         [NEW] thư mục chứa FAS model
│   └── MiniFASNetV2SE.onnx         [NEW] ~4MB, download thủ công hoặc script
├── app/
│   ├── config.py                   [MODIFY] thêm FAS config
│   ├── antispoof_engine.py         [NEW] singleton wrapper cho MiniFASNetV2SE
│   ├── face_engine.py              [MODIFY] thêm helper trả raw image + bbox
│   ├── schemas.py                  [MODIFY] thêm antispoof response models
│   └── routes/
│       └── face.py                 [MODIFY] thêm FAS gate vào /register & /recognize
├── main.py                         [MODIFY] init antispoof engine trong lifespan
├── Dockerfile                      [MODIFY] COPY models/ vào image
└── requirements.txt                [KHÔNG ĐỔI] — đã có onnxruntime
```

---

## 2. Các bước thực hiện

### Step 1: Download model weights

Download `MiniFASNetV2SE.onnx` từ `yakhyo/face-anti-spoofing` repository.

```
ai-service/models/MiniFASNetV2SE.onnx   (~4MB)
```

Xác nhận model input/output format:
- Input: `[1, 3, 80, 80]` float32 (CHW, normalized)
- Output: `[1, 2]` (softmax: [fake_prob, real_prob])

> **Lưu ý:** Nếu output format khác (vd: `[real_prob, fake_prob]`), cần verify bằng test thủ công trước.

---

### Step 2: Tạo `app/antispoof_engine.py`

Singleton wrapper cho MiniFASNetV2SE ONNX model.

**Responsibilities:**
- Load model 1 lần lúc startup (giống `face_engine.py`)
- Cung cấp method `predict(image, bbox) → dict`
- Xử lý crop face với `scale=2.7`, resize `80×80`, normalize

**Interface:**
```python
def init(model_path: str) -> None
    """Load ONNX model. Gọi 1 lần lúc startup."""

def predict(img: np.ndarray, bbox: list[int]) -> dict:
    """
    Args:
        img: BGR image (full frame, numpy array)
        bbox: [x1, y1, x2, y2] từ InsightFace detect

    Returns: {
        "is_real": bool,
        "real_score": float,   # 0.0 → 1.0
        "fake_score": float,   # 0.0 → 1.0
    }
    """
```

**Chi tiết preprocessing pipeline:**
```
1. Crop face từ full image với scale=2.7 (lấy thêm context xung quanh)
2. Resize → 80×80
3. BGR → RGB (tuỳ model, cần verify)
4. Normalize: (pixel - 127.5) / 128.0  →  range [-1, 1]
5. Transpose: HWC → CHW
6. Add batch dim: [1, 3, 80, 80]
```

---

### Step 3: Sửa `app/config.py`

Thêm anti-spoofing settings:

```python
# ── Anti-Spoofing settings ──
FAS_MODEL_PATH: Path = BASE_DIR / "models" / "MiniFASNetV2SE.onnx"
FAS_THRESHOLD: float = float(os.getenv("FAS_THRESHOLD", "0.6"))
FAS_CROP_SCALE: float = 2.7
FAS_INPUT_SIZE: tuple[int, int] = (80, 80)
FAS_ENABLED: bool = os.getenv("FAS_ENABLED", "true").lower() == "true"
```

- `FAS_THRESHOLD = 0.6`: `real_score` phải > 0.6 mới pass (strict hơn 0.5 mặc định)
- `FAS_ENABLED`: env var để dễ toggle on/off khi test

---

### Step 4: Sửa `app/face_engine.py`

Thêm helper function trả cả raw image BGR (cho antispoof cần full frame):

```python
def detect_faces_with_image(image_bytes: bytes) -> tuple[np.ndarray, list[dict]]:
    """
    Giống detect_faces() nhưng trả thêm raw image BGR.
    Returns: (cv2_image, [{"bbox": ..., "embedding": ..., "det_score": ...}])
    """
    img = _bytes_to_cv2(image_bytes)
    faces = get_engine().get(img)
    results = []
    for face in faces:
        results.append({
            "bbox": face.bbox.astype(int).tolist(),
            "det_score": float(face.det_score),
            "embedding": face.normed_embedding,
        })
    return img, results
```

**Lý do:** `detect_faces()` hiện tại chỉ trả list[dict], nhưng antispoof cần raw image + bbox để crop với scale=2.7. Thêm 1 function mới, không sửa function cũ — backwards compatible.

---

### Step 5: Sửa `app/schemas.py`

Thêm antispoof fields vào response:

```python
# ── Anti-Spoofing ─────────────────────────────
class AntiSpoofResult(BaseModel):
    is_real: bool
    real_score: float
    fake_score: float
```

Sửa `RecognizeResponse`:
```python
class RecognizeResponse(BaseModel):
    total_faces: int
    recognized: list[FaceMatch]
    unknown_count: int
    antispoof: AntiSpoofResult | None = None    # NEW — None nếu FAS disabled
```

Sửa `RegisterResponse`:
```python
class RegisterResponse(BaseModel):
    success: bool
    message: str
    person_id: str | None = None
    antispoof: AntiSpoofResult | None = None    # NEW
```

---

### Step 6: Sửa `app/routes/face.py`

**Thay đổi `/register` endpoint:**
```python
@router.post("/register", response_model=RegisterResponse)
async def register_face(...):
    image_bytes = await file.read()

    # 1. Detect
    img, faces = face_engine.detect_faces_with_image(image_bytes)
    if not faces:
        raise HTTPException(400, "No face detected")
    if len(faces) > 1:
        raise HTTPException(400, "Multiple faces detected — only 1 allowed")

    best_face = faces[0]

    # 2. Anti-Spoof check
    antispoof_result = None
    if config.FAS_ENABLED:
        result = antispoof_engine.predict(img, best_face["bbox"])
        antispoof_result = AntiSpoofResult(**result)
        if not result["is_real"]:
            raise HTTPException(403, detail="Spoof detected — fake face rejected")

    # 3. Save embedding
    embedding_store.save_embedding(person_id, name, best_face["embedding"])

    return RegisterResponse(
        success=True,
        message=f"Registered '{name}' (ID: {person_id})",
        person_id=person_id,
        antispoof=antispoof_result,
    )
```

**Thay đổi `/recognize` endpoint:**
Logic tương tự — antispoof check trước, nếu FAKE thì 403.

**Thay đổi `/detect` endpoint:**
Thêm optional antispoof result vào response nếu `FAS_ENABLED`.

---

### Step 7: Sửa `main.py`

Thêm init antispoof engine trong lifespan:

```python
from app import face_engine, embedding_store, antispoof_engine

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("[Startup] Loading InsightFace model …")
    face_engine.init()
    print("[Startup] Loading Anti-Spoof model …")
    antispoof_engine.init()
    embedding_store.load_all()
    print("[Startup] Ready!")
    yield
    print("[Shutdown] Bye!")
```

Sửa `/health`:
```python
@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "model": "insightface",
        "antispoof": "MiniFASNetV2SE" if config.FAS_ENABLED else "disabled",
    }
```

---

### Step 8: Sửa `Dockerfile`

Thêm COPY model vào image:

```dockerfile
COPY . .

# Create data & models directory
RUN mkdir -p data/embeddings
# models/ đã được COPY cùng với "COPY . ." ở trên
# Chỉ cần đảm bảo models/MiniFASNetV2SE.onnx tồn tại lúc build
```

> Model chỉ ~4MB nên COPY thẳng vào image, không cần volume riêng.

---

## 3. Test plan

### Test 1: Health check
```bash
curl http://localhost:8000/health
# Expected: {"status":"ok","model":"insightface","antispoof":"MiniFASNetV2SE"}
```

### Test 2: Register với ảnh thật
```bash
curl -X POST http://localhost:8000/api/faces/register \
  -F "person_id=TEST001" \
  -F "name=Test User" \
  -F "file=@real_photo.jpg"
# Expected: 200 + antispoof.is_real = true
```

### Test 3: Register với ảnh giả (chụp màn hình)
```bash
curl -X POST http://localhost:8000/api/faces/register \
  -F "person_id=FAKE001" \
  -F "name=Fake User" \
  -F "file=@screen_capture.jpg"
# Expected: 403 + "Spoof detected"
```

### Test 4: Register với ảnh in (in ra giấy rồi chụp lại)
```bash
# Tương tự test 3, expected 403
```

### Test 5: Recognize với ảnh giả
```bash
curl -X POST http://localhost:8000/api/faces/recognize \
  -F "file=@screen_capture.jpg"
# Expected: 403 + "Spoof detected"
```

### Test 6: FAS disabled
```bash
# Set FAS_ENABLED=false trong docker-compose.yml
# Tất cả requests phải hoạt động bình thường như cũ (không có antispoof check)
```

---

## 4. Files tạo ảnh test

Cần chuẩn bị trước khi test:
- `real_photo.jpg` — ảnh selfie thật, chụp trực tiếp bằng camera
- `screen_capture.jpg` — hiển thị ảnh người trên màn hình, rồi chụp lại bằng camera khác
- `printed_photo.jpg` — in ảnh ra giấy, rồi chụp lại bằng camera

---

## 5. Thứ tự implement (checklist)

- [ ] Download `MiniFASNetV2SE.onnx` → `ai-service/models/`
- [ ] Verify model input/output bằng script test nhanh
- [ ] Tạo `app/antispoof_engine.py`
- [ ] Sửa `app/config.py` — thêm FAS config
- [ ] Sửa `app/face_engine.py` — thêm `detect_faces_with_image()`
- [ ] Sửa `app/schemas.py` — thêm `AntiSpoofResult`
- [ ] Sửa `app/routes/face.py` — thêm FAS gate
- [ ] Sửa `main.py` — init antispoof trong lifespan
- [ ] Sửa `Dockerfile` (nếu cần)
- [ ] `docker compose up --build`
- [ ] Test health check
- [ ] Test ảnh thật → pass
- [ ] Test ảnh giả → reject
- [ ] Test FAS_ENABLED=false → backward compatible

---

## 6. Rủi ro & Giải pháp

| Rủi ro | Xác suất | Giải pháp |
|---|---|---|
| Model output format khác dự kiến | Trung bình | Verify bằng test script trước khi integrate |
| Preprocessing (normalize/color) sai | Trung bình | So sánh kỹ với code gốc trong repo Minivision |
| Model quá nhạy → reject ảnh thật | Thấp | Tuning `FAS_THRESHOLD` (bắt đầu 0.5, tăng dần) |
| ONNX model không tương thích Python 3.10 | Rất thấp | `onnxruntime` đã chạy OK với InsightFace, cùng runtime |

---

## 7. Không nằm trong scope

- ❌ Frontend changes (detect, UI guidance)
- ❌ Backend changes (NestJS, database)
- ❌ Multi-frame / Super Vector pipeline
- ❌ Performance optimization (ThreadPoolExecutor cho multi-frame)
- ❌ Production hardening (rate limiting, auth)

Các phần trên sẽ được xử lý sau khi anti-spoofing đã test thành công trên AI service.
