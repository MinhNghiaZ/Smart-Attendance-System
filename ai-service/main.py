"""
Smart Attendance System — AI Face Recognition Service
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import config, face_engine, embedding_store, antispoof_engine, mask_engine
from app.routes.face import router as face_router
from app.routes.verify import router as verify_router


# ──────────────────────────────────────────────
# Lifespan: load model + embeddings once at startup
# ──────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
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

    embedding_store.load_all()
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

# CORS — allow Next.js frontend and NestJS backend to call this service
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes
app.include_router(face_router)
app.include_router(verify_router)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "model": "insightface",
        "antispoof": "MiniFASNetV2" if config.FAS_ENABLED else "disabled",
        "mask_detector": "MobileNetV2" if config.MASK_DETECTION_ENABLED else "disabled",
    }