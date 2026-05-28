# Walkthrough: InsightFace AI Service Setup

## Kết quả

✅ AI service chạy thành công trên Docker tại `http://localhost:8000`

## Files tạo/sửa

| File | Thay đổi |
|---|---|
| [requirements.txt](file:///d:/Smart-Attendance-System/ai-service/requirements.txt) | 7 dependencies (insightface, onnxruntime, fastapi, ...) |
| [app/config.py](file:///d:/Smart-Attendance-System/ai-service/app/config.py) | Config tập trung |
| [app/face_engine.py](file:///d:/Smart-Attendance-System/ai-service/app/face_engine.py) | InsightFace wrapper singleton |
| [app/embedding_store.py](file:///d:/Smart-Attendance-System/ai-service/app/embedding_store.py) | File-based embedding storage |
| [app/schemas.py](file:///d:/Smart-Attendance-System/ai-service/app/schemas.py) | Pydantic models |
| [app/routes/face.py](file:///d:/Smart-Attendance-System/ai-service/app/routes/face.py) | 5 face API endpoints |
| [main.py](file:///d:/Smart-Attendance-System/ai-service/main.py) | FastAPI app + lifespan + CORS |
| [Dockerfile](file:///d:/Smart-Attendance-System/ai-service/Dockerfile) | build-essential + libgl1 + libglib2.0-0 |
| [docker-compose.yml](file:///d:/Smart-Attendance-System/docker-compose.yml) | Orchestration + volume mounts |
| [.dockerignore](file:///d:/Smart-Attendance-System/ai-service/.dockerignore) | Build optimization |

## API Endpoints

| Method | Endpoint | Mô tả |
|--------|----------|--------|
| `POST` | `/api/faces/register` | Đăng ký khuôn mặt (upload ảnh + person_id + name) |
| `POST` | `/api/faces/recognize` | Nhận diện khuôn mặt từ ảnh |
| `POST` | `/api/faces/detect` | Detect khuôn mặt (bounding boxes) |
| `GET`  | `/api/faces` | List tất cả người đã đăng ký |
| `DELETE` | `/api/faces/{person_id}` | Xóa embedding |
| `GET`  | `/health` | Health check |

## Cách dùng

```bash
# Start
docker compose up --build

# Stop
docker compose down

# Swagger UI
http://localhost:8000/docs
```

## Chuyển sang GPU sau này

Chỉ 2 thay đổi:
1. `requirements.txt`: đổi `onnxruntime` → `onnxruntime-gpu`
2. `app/config.py`: đổi `CTX_ID = -1` → `CTX_ID = 0`

## Verified

- ✅ Docker build thành công
- ✅ Model `buffalo_l` tải và load OK
- ✅ Health check: `{"status": "ok", "model": "insightface"}`
- ✅ Tất cả 6 endpoints registered trong OpenAPI
