"""
Smart Attendance System — AI Face Recognition Service
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app import config, face_engine, antispoof_engine, mask_engine
from app.security import service_key, valid_service_key
from app.routes.verify import router as verify_router


# ──────────────────────────────────────────────
# Lifespan: load model + embeddings once at startup
# ──────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    service_key()  # Fail before expensive model initialization if misconfigured.
    print("[Startup] Loading InsightFace model …")
    face_engine.init()

    if config.FAS_ENABLED:
        print("[Startup] Loading Anti-Spoof model …")
        antispoof_engine.init()
    else:
        print("[Startup] Anti-Spoof DISABLED (FAS_ENABLED=false)")

    if config.MASK_DETECTION_ENABLED:
        print("[Startup] Loading Mask Detector model …")
        mask_engine.init()
    else:
        print("[Startup] Mask Detector DISABLED (MASK_DETECTION_ENABLED=false)")

    print("[Startup] Ready!")
    yield
    # Shutdown (cleanup if needed)
    print("[Shutdown] Bye!")


# ──────────────────────────────────────────────
# App
# ──────────────────────────────────────────────
app = FastAPI(
    title="Smart Attendance — AI Service",
    description="Face detection & recognition powered by InsightFace",
    version="0.1.0",
    lifespan=lifespan,
)

@app.middleware("http")
async def authenticate_inference(request: Request, call_next):
    # Authenticate before FastAPI parses multipart uploads. Health stays public
    # on the internal network so infrastructure probes need no secret.
    if request.url.path.rstrip("/") == "/api/faces/verify":
        try:
            authorized = valid_service_key(request.headers.get("X-AI-Service-Key", ""))
        except RuntimeError:
            return JSONResponse(status_code=503, content={"detail": "Inference authentication unavailable"})
        if not authorized:
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})
    return await call_next(request)

# Routes
app.include_router(verify_router)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "model": "insightface",
        "antispoof": "MiniFASNetV2" if config.FAS_ENABLED else "disabled",
        "mask_detector": "MobileNetV2" if config.MASK_DETECTION_ENABLED else "disabled",
    }
