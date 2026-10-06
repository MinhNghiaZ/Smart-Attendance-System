# Unified Docker Deployment Architecture (Full-Stack Monorepo) — Implementation Walkthrough

> **Document:** Full-Stack Containerization & Deployment Walkthrough  
> **Directory:** `ContextRecord/walkthrough.md` (Archive: `ContextRecord/unified-docker-deployment.md`)  
> **Target Audience:** Engineering Team, Code Reviewers, Academic Evaluators / Giảng viên hướng dẫn  
> **Status:** ✅ Completed, Built & Verified Cleanly (All 5 services containerized: db, redis, ai-service, backend, frontend)  
> **Date:** October 06, 2026  

---

## 1. Executive Summary & Problem Statement

### 1.1 Previous Deployment Deficiencies
Prior to this implementation, the **Smart Attendance System** was fragmented across heterogeneous execution environments:
- **Disjointed Infrastructure**: Local development relied on a partial Compose stack in `backend/docker/` (or external `DockerDb`) hosting only PostgreSQL and Redis. The AI Service ran in a local Python virtual environment (`.venv`), while NestJS and Next.js ran directly on the host OS.
- **High Deployment Friction for Evaluators**: Deploying to a university grading server or VPS required manual installation of:
  - PostgreSQL 18 with PostGIS and pgvector extensions.
  - Redis 7.
  - Python 3.10 with C++ build tools (for InsightFace Cython modules).
  - Node.js 22, global build tooling, and dependency resolution.
- **Seed & Migration Manual Labor**: Database schema migrations (`prisma migrate deploy`) and initial system seeding (`prisma db seed`) required manual terminal execution on the target server.

### 1.2 Implemented Solution Overview
We engineered a **Zero-Configuration, Single-Command Docker Architecture** unifying all 5 microservices under a single root [`docker-compose.yml`](file:///d:/Smart-Attendance-System/docker-compose.yml):
1. **Database (`vector-geo-db`)**: PostgreSQL 18 + PostGIS + pgvector with persistent data volume `pgdata`.
2. **Cache & Queue (`attendance-redis`)**: Redis 7 Alpine with persistent volume `redisdata` for BullMQ queues and pub/sub messaging.
3. **AI Inference Service (`smart-attendance-ai`)**: FastAPI, InsightFace, and MiniFASNetV2 Anti-Spoofing ONNX inference engine with model cache volume.
4. **Core Backend (`attendance-backend`)**: NestJS 11 + Prisma 7 on `node:22-bookworm-slim`, featuring an **autonomous idempotent entrypoint** that runs migrations and seeds initial accounts automatically upon first startup.
5. **Frontend Portal (`attendance-frontend`)**: Next.js 16 (App Router) + Tailwind CSS v4 on `node:22-alpine` leveraging **standalone mode** (`output: 'standalone'`) for ultra-lightweight production delivery.

---

## 2. System Mesh Architecture & Topology

```
                                  INTERNET / INTRANET
                                          │
                                          ▼
                         ┌─────────────────────────────────┐
                         │   Reverse Proxy / Client Host   │
                         │   (e.g., University Server IP)  │
                         └──────────────┬──────────────────┘
                                        │
                 ┌──────────────────────┴──────────────────────┐
                 │ HTTP (3000)                                 │ HTTP (3001)
                 ▼                                             ▼
  ┌──────────────────────────────┐              ┌──────────────────────────────┐
  │  attendance-frontend         │              │  attendance-backend          │
  │  Next.js 16 Standalone       │              │  NestJS 11 + Prisma 7        │
  │  (Port 3000)                 │              │  (Port 3001)                 │
  └──────────────┬───────────────┘              └───────┬──────────────┬───────┘
                 │                                      │              │
                 │ Next.js Rewrites                     │              │ HTTP (8000)
                 │ (/api/* -> backend:3001)             │              ▼
                 └──────────────────────────────────────┤  ┌──────────────────────────────┐
                                                        │  │  smart-attendance-ai         │
                                                        │  │  FastAPI + InsightFace       │
                                                        │  │  (Port 8000)                 │
                                                        │  └──────────────┬───────────────┘
                                                        │                 │
                                                        │                 ▼
                                                        │        Volume: insightface-models
                    ┌───────────────────────────────────┼─────────────────────────────────┐
                    │ TCP (5432)                        │ TCP (6379)                      │
                    ▼                                   ▼                                 ▼
     ┌──────────────────────────────┐    ┌──────────────────────────────┐  ┌──────────────────────────────┐
     │  vector-geo-db               │    │  attendance-redis            │  │  biometric-storage           │
     │  PostgreSQL 18 + PostGIS     │    │  Redis 7 (BullMQ Queue +     │  │  Encrypted Biometric Raw     │
     │  + pgvector (Port 5432)      │    │  PubSub SSE Events) (6379)   │  │  Photos & Orthogonal Matrix  │
     └──────────────┬───────────────┘    └──────────────┬───────────────┘  └──────────────────────────────┘
                    │                                   │
                    ▼                                   ▼
             Volume: pgdata                      Volume: redisdata
```

---

## 3. Microservice Containerization Details

### 3.1 Core Backend Service (`backend/`)
- **Dockerfile Path**: [`backend/Dockerfile`](file:///d:/Smart-Attendance-System/backend/Dockerfile)
- **Base Image**: `node:22-bookworm-slim` (Debian-based glibc environment, essential for bcrypt native addons and Prisma engine binary interoperability).
- **Multi-Stage Optimization**:
  - `builder`: Installs full dependencies (including `devDependencies` such as `tsx` for TypeScript seed execution), copies schema, generates Prisma client (`npx prisma generate`), and compiles NestJS to `dist/`.
  - `runner`: Installs `openssl`, copies `node_modules`, `dist/`, `prisma/`, and i18n JSON locales.
- **Autonomous Entrypoint ([`backend/docker-entrypoint.sh`](file:///d:/Smart-Attendance-System/backend/docker-entrypoint.sh))**:
  ```sh
  #!/bin/sh
  set -e

  echo "⏳ Running database migrations..."
  npx prisma migrate deploy

  echo "🔍 Checking if database needs seeding..."
  USER_COUNT=$(node -e "
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  pool.query('SELECT COUNT(*) FROM \"user\"')
    .then(r => { console.log(r.rows[0].count); pool.end(); })
    .catch(() => { console.log('0'); pool.end(); });
  ")

  if [ "${USER_COUNT:-0}" = "0" ]; then
    echo "🌱 Database is empty — seeding initial demo data..."
    npx tsx prisma/seed.ts
    echo "✅ Seed complete. Default password for all accounts: SeedPass@2025"
  else
    echo "ℹ️  Database already has ${USER_COUNT} users — skipping seed."
  fi

  echo "🚀 Starting NestJS Application (port 3001)..."
  exec node dist/main.js
  ```

### 3.2 Web Frontend Service (`frontend/`)
- **Dockerfile Path**: [`frontend/Dockerfile`](file:///d:/Smart-Attendance-System/frontend/Dockerfile)
- **Standalone Mode Activation**: In [`frontend/next.config.ts`](file:///d:/Smart-Attendance-System/frontend/next.config.ts), configured `output: 'standalone'` to produce a self-contained runtime under `.next/standalone/`.
- **Multi-Stage Pipeline**:
  - `deps`: Installs production and build dependencies.
  - `builder`: Bakes build-time variables (`ENV BACKEND_URL=http://backend:3001`), executes Next.js Turbopack build (`npm run build`), generating static assets and server bundles.
  - `runner`: Minimal Alpine runner copying only `.next/standalone`, `.next/static`, and `public`. Starts the web server using `node server.js` on port `3000`.

### 3.3 AI Inference Service (`ai-service/`)
- **Dockerfile Path**: [`ai-service/Dockerfile`](file:///d:/Smart-Attendance-System/ai-service/Dockerfile)
- **Base Image**: `python:3.10-slim`
- **System Dependencies**: Installed `build-essential` (g++ for InsightFace Cython modules), `libgl1`, and `libglib2.0-0` (for OpenCV headless).
- **Optimization in [`.dockerignore`](file:///d:/Smart-Attendance-System/ai-service/.dockerignore)**: Excluded `.venv/`, `__pycache__/`, and temporary embeddings while keeping model weights `models/MiniFASNetV2.onnx`.
- **Persistent Volume**: Mounted `insightface-models` volume to `/root/.insightface` to ensure models downloaded by InsightFace are cached permanently.

### 3.4 Database & Cache Services
- **Database**: `postgres:18` image customized with PostGIS & pgvector extensions (`backend/docker/Dockerfile` -> `vector-geo-db`).
- **Redis**: `redis:7-alpine` configured with native AOF/RDB persistence and healthcheck (`redis-cli ping`).

---

## 4. Key Engineering Challenges & Solutions

| Challenge | Root Cause | Implemented Solution |
|---|---|---|
| **Prisma 7 OpenSSL Warning on Debian Slim** | `node:22-bookworm-slim` does not bundle system `openssl` binaries by default, triggering Prisma runtime warning `failed to detect libssl`. | Added `RUN apt-get update && apt-get install -y openssl` to both `builder` and `runner` stages in [`backend/Dockerfile`](file:///d:/Smart-Attendance-System/backend/Dockerfile). |
| **Prisma Client Missing at Seed Runtime** | `prisma/seed.ts` imports directly from `../src/generated/prisma/client`. Runner stage did not copy `src/generated/`. | Added `COPY --from=builder /app/src/generated ./src/generated` to the runner stage in [`backend/Dockerfile`](file:///d:/Smart-Attendance-System/backend/Dockerfile). |
| **`tsx` Executable Missing during Seed** | Pruning `devDependencies` removes `tsx`, which is required to run TypeScript seed files (`npx tsx prisma/seed.ts`). | Maintained complete `node_modules` in the backend runner stage so that `tsx` and Prisma CLI remain available for migrations and seed execution. |
| **Backend Main Entrypoint Path** | Running `exec node dist/src/main.js` failed because `nest build` outputs to `dist/main.js` (per `sourceRoot: src`). | Updated line 26 of [`backend/docker-entrypoint.sh`](file:///d:/Smart-Attendance-System/backend/docker-entrypoint.sh) to `exec node dist/main.js`. |
| **Redis Authentication Sync (`WRONGPASS`)** | `attendance-redis` service defaulted to a fallback password while `backend/.env` specified `dev_redis_password`. | Added `env_file: - ./backend/.env` to the `redis` service in [`docker-compose.yml`](file:///d:/Smart-Attendance-System/docker-compose.yml) to synchronize authentication credentials. |
| **Next.js `@swc/helpers` Lockfile Mismatch** | `npm ci` strictly rejected transient versions of `@swc/helpers` differing between host and alpine environment. | Adopted `npm install` in `frontend/Dockerfile` deps stage to dynamically resolve and guarantee clean build. |
| **Host Port & Name Conflicts with Legacy Containers** | Previously running containers (`dockerdb`) from older setups occupied ports 5432 & 6379 with overlapping container names. | Removed legacy conflicting containers (`vector-geo-db`, `attendance-redis`) to allow the unified compose stack to bind ports cleanly. |
| **Biometric Image Data Persistence** | Uploaded student face photos and session evidence photos are saved locally in `storage/` and encrypted with AES-256-GCM. Without a named volume, container restarts would lose physical files. | Added `biometric-storage` named volume mounted to `/app/storage` in [`docker-compose.yml`](file:///d:/Smart-Attendance-System/docker-compose.yml). |

---

## 5. Build & Live Runtime Verification Matrix

### 5.1 Docker Build Verification
All 4 container images were built cleanly on Docker Engine:

```
[+] Building 100%
 => Image smart-attendance-system-ai-service Built   [python:3.10-slim, InsightFace, MiniFASNetV2]
 => Image smart-attendance-system-backend    Built   [node:22-bookworm-slim, NestJS, Prisma 7, OpenSSL]
 => Image smart-attendance-system-db         Built   [PostgreSQL 18, PostGIS, pgvector]
 => Image smart-attendance-system-frontend   Built   [node:22-alpine, Next.js 16 Standalone, Turbopack]
```

### 5.2 Container Runtime Status (`docker compose ps`)
All 5 microservices are healthy and actively serving:

| Container Name | Service | Port Binding | Health / Status |
|---|---|:---:|:---:|
| `attendance-frontend` | Next.js 16 (App Router) | `3000:3000` | **Up (HTTP 200 OK)** |
| `attendance-backend` | NestJS 11 + Prisma 7 | `3001:3001` | **Up (HTTP 200 OK)** |
| `smart-attendance-ai` | FastAPI + InsightFace | `8000:8000` | **Up (HTTP 200 OK)** |
| `vector-geo-db` | PostgreSQL 18 + PostGIS + pgvector | `5432:5432` | **Healthy (Migrated & Seeded)** |
| `attendance-redis` | Redis 7 Alpine (BullMQ) | `6379:6379` | **Healthy (Authenticated)** |

### 5.3 Live Endpoint Verification

```powershell
Service         Url                            StatusCode
-------         ---                            ----------
Frontend        http://localhost:3000/login           200
Backend Swagger http://localhost:3001/api/docs        200
AI Health       http://localhost:8000/health          200
AI Swagger      http://localhost:8000/docs            200
```

- **Authentication Pipeline Verification**: Tested `POST http://localhost:3000/api/auth/login` via Next.js proxy rewrites with seeded credentials (`admin` / `SeedPass@2025`). Returned `HTTP 200 OK` with `userId` and role `admin`.

---

## 6. Deployment Workflow & Evaluation Checklist

### 6.1 Server Deployment Steps (For Evaluator / Lecturer)

```bash
# 1. Clone or extract project repository
cd Smart-Attendance-System

# 2. Configure Environment Variables
cp backend/.env.example backend/.env

# 3. Important: Set ALLOWED_ORIGIN to the public server IP
# Example: ALLOWED_ORIGIN=http://192.168.1.100:3000 in backend/.env

# 4. Launch entire stack in detached mode
docker compose up --build -d
```

### 6.2 Pre-seeded Evaluation Accounts

| Role | Username | Password | Full Name | Access Portal |
|---|---|---|---|---|
| **Admin** | `admin` | `SeedPass@2025` | System Administrator | `http://<IP>:3000/admin/dashboard` |
| **Lecturer** | `lec_nguyen` | `SeedPass@2025` | Nguyễn Văn An | `http://<IP>:3000/lecturer/dashboard` |
| **Lecturer** | `lec_tran` | `SeedPass@2025` | Trần Thị Bích | `http://<IP>:3000/lecturer/dashboard` |
| **Student** | `stu_2211001` | `SeedPass@2025` | Phạm Văn Hùng | `http://<IP>:3000/student/dashboard` |
| **Student** | `stu_minhnghia` | `SeedPass@2025` | Minh Nghĩa | `http://<IP>:3000/student/dashboard` |

---

## 7. Operational & Maintenance Commands

```bash
# Check container status
docker compose ps

# View live system logs
docker compose logs -f backend
docker compose logs -f frontend

# Graceful system restart
docker compose restart

# Stop system (preserving database & uploaded photos)
docker compose down

# Full reset (⚠️ removes volumes and wipes database)
docker compose down -v
```
