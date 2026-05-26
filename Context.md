# Project Context: Smart Attendance System

## 1. System Overview
A modern, microservices-based Smart Attendance System utilizing facial recognition and liveness detection. The system is designed for high accuracy, low latency ("Zero-Friction UX"), and scalable deployment. 

The project utilizes a **Monorepo** structure:
* `/frontend`: Next.js (React, TailwindCSS)
* `/backend`: NestJS (Node.js) + PostgreSQL (with `pgvector` for embedding search)
* `/ai-service`: Python (FastAPI) + InsightFace

---

## 2. AI Service Architecture (Python/FastAPI)
The AI service acts as an isolated, **stateless** processing engine. Its sole responsibility is to receive images, validate them, and return a 512-dimensional feature vector.

* **Core AI Engine:** `insightface` using the `buffalo_l` model package (SCRFD for face detection + ArcFace/ResNet100 for feature extraction).
* **Runtime:** Currently targeting CPU (`onnxruntime`, `ctx_id=-1`). Designed for seamless transition to GPU (`onnxruntime-gpu`, `ctx_id=0`) in the future without changing business logic.
* **Image Processing:** `opencv-python-headless` (optimized for Docker environments, no GUI dependencies).
* **Anti-Spoofing (Planned):** Integration of a Face Anti-Spoofing (FAS) model (e.g., DeepPixBiS or a lightweight ViT) to detect printed photos or screen replays.

---

## 3. The Core Algorithm: "Burst Capture & Feature Fusion"
To maximize accuracy and bypass environmental noise (poor lighting, motion blur) without burdening the server, the system employs the following pipeline:

1. **Client-side check:** The Next.js frontend captures a burst of 3 frames and filters out blurry ones.
2. **Anti-Spoofing Gate:** The AI service runs the FAS model on the best frame (Key Frame). If fake, the pipeline drops.
3. **Feature Fusion:** If real, InsightFace extracts 512-d embeddings from all 3 frames ($V_1, V_2, V_3$). The AI calculates the average of these vectors to create a highly accurate **"Super Vector"**:
   $$V_{super} = \frac{V_1 + V_2 + V_3}{3}$$
4. **Stateless Return:** The AI service returns this single 512-d vector to NestJS. **The AI service does NOT store data, connect to a database, or save images.** *(Note: During the current isolated testing phase, temporary `.npy` file storage and mock `/register` / `/recognize` endpoints are used, but they will be removed in production).*

---

## 4. Infrastructure & DevOps
* **Dockerized:** All services run in Docker containers.
* **Base Image (AI):** `python:3.10-slim` (Ensures compatibility with C++ bindings of InsightFace while keeping the image lightweight).
* **Orchestration:** Managed via a root-level `docker-compose.yml`.
* **Networking:** NestJS communicates with the AI service securely via internal Docker networking (e.g., `http://ai-service:8000`).
* **Caching:** Model weights (`buffalo_l` ~330MB) are cached using Docker Named Volumes (`~/.insightface`) to prevent re-downloading on container restarts.

---

## 5. Current Development Goal
We are currently in the **"Standalone AI Testing"** phase. The AI service is running locally with temporary endpoints to verify InsightFace accuracy, volume mounting, and Docker build stability. Once verified, the AI service will be refactored to a strictly stateless `/extract` endpoint, and Backend (NestJS) will take over the vector database management using `pgvector`.