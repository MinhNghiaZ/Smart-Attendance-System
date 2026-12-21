> **[ARCHIVED / LƯU TRỮ LỊCH SỬ]:** This file is a historical development record superseded by [`docs/DEPLOYMENT.md`](../../DEPLOYMENT.md) and [`docs/vi/DEPLOYMENT.md`](../../vi/DEPLOYMENT.md). Do not rely on this file for current production configuration.

# System Test Endpoints & Access Guide

> **Document:** Quick Access & Testing URL Directory  
> **Directory:** `ContextRecord/system-access-guide.md`  
> **Status:** Active Reference Guide  
> **Target Audience:** Developers, QA, Evaluators  

---

## 💻 1. Local Machine Profile

> [!NOTE]
> **Developer Workstation Configuration**
> - **Computer Name:** `<DEV_HOSTNAME>`
> - **Local LAN IPv4 (Wi-Fi):** `<LAN_IP>` *(Depends on current network connection / Tùy mạng)*
> - **Purpose:** Use this LAN IP to test camera check-in on **mobile devices (smartphones/tablets)** connected to the same Wi-Fi network.

> [!IMPORTANT]
> **CORS Configuration for Mobile Testing**
> If accessing from a smartphone using `http://<LAN_IP>:3000`, ensure your `backend/.env` file permits your LAN origin:
> ```env
> ALLOWED_ORIGIN=http://localhost:3000,http://<LAN_IP>:3000
> ```

---

## 🚀 2. Quick Access Dashboard

### 🌐 1. Web Application Portal (Port `3000`)
*Unified authentication portal with automatic role-based routing (Student / Lecturer / Admin).*

* **Localhost (This Laptop):**  
  👉 [http://localhost:3000/login](http://localhost:3000/login)
* **LAN / Mobile (`<LAN_IP>` - Tùy mạng):**  
  👉 [http://<LAN_IP>:3000/login](http://<LAN_IP>:3000/login)

---

### 📚 2. Backend REST API & Swagger UI (Port `3001`)
*Interactive OpenAPI documentation for testing all backend NestJS endpoints.*

* **Localhost (This Laptop):**  
  👉 [http://localhost:3001/api/docs](http://localhost:3001/api/docs)
* **LAN / Mobile (`<LAN_IP>` - Tùy mạng):**  
  👉 [http://<LAN_IP>:3001/api/docs](http://<LAN_IP>:3001/api/docs)

---

### 🤖 3. AI Biometric Service (Port `8000`)
*FastAPI microservice executing InsightFace feature extraction and MiniFASNetV2 anti-spoofing.*

* **Interactive Swagger UI:**  
  * Local: [http://localhost:8000/docs](http://localhost:8000/docs)  
  * LAN: [http://<LAN_IP>:8000/docs](http://<LAN_IP>:8000/docs)
* **ReDoc Specification:**  
  * Local: [http://localhost:8000/redoc](http://localhost:8000/redoc)  
  * LAN: [http://<LAN_IP>:8000/redoc](http://<LAN_IP>:8000/redoc)
* **Engine Health Check:**  
  * Local: [http://localhost:8000/health](http://localhost:8000/health)  
  * LAN: [http://<LAN_IP>:8000/health](http://<LAN_IP>:8000/health)

---

## 🔑 3. Pre-Seeded Demo Accounts

> **Universal Password:** `SeedPass@2025`

| Role | Username | Password | Redirect Portal | Primary Functions |
|---|---|---|---|---|
| 👑 **Admin** | `admin` | `SeedPass@2025` | `/admin/dashboard` | Rooms (GPS), Subnets (IP), Subjects, User access |
| 👨‍🏫 **Lecturer** | `lec_nguyen` | `SeedPass@2025` | `/lecturer/dashboard` | Live attendance monitoring, Timetable, Disputes |
| 👨‍🏫 **Lecturer** | `lec_tran` | `SeedPass@2025` | `/lecturer/dashboard` | Live attendance monitoring, Timetable, Disputes |
| 🎓 **Student** | `stu_2211001` | `SeedPass@2025` | `/student/dashboard` | Face registration, GPS check-in, Attendance history |
| 🎓 **Student** | `stu_minhnghia` | `SeedPass@2025` | `/student/dashboard` | Face registration, GPS check-in, Attendance history |

---

## 📱 4. Web Application Routes (Port 3000)

### 4.1 Student Mobile PWA (`/student/*`)
Optimized for mobile viewports with edge camera face capture and GPS geofencing:

| Page | Localhost URL | Purpose |
|---|---|---|
| **Dashboard** | [http://localhost:3000/student/dashboard](http://localhost:3000/student/dashboard) | Daily sessions, check-in time windows, status badges |
| **Face Registration** | [http://localhost:3000/student/face-register](http://localhost:3000/student/face-register) | Webcam registration & 512-dim face vector enrollment |
| **Attendance History**| [http://localhost:3000/student/history](http://localhost:3000/student/history) | Semester records, attendance rate, late logs |
| **Profile & Settings** | [http://localhost:3000/student/settings](http://localhost:3000/student/settings) | Student profile, password reset |
| **Live Check-in** | `http://localhost:3000/student/checkin/[session_id]` | Dynamic camera session with liveness prompt |

---

### 4.2 Lecturer Portal (`/lecturer/*`)
Desktop interface for session orchestration and realtime roster monitoring:

| Page | Localhost URL | Purpose |
|---|---|---|
| **Dashboard** | [http://localhost:3000/lecturer/dashboard](http://localhost:3000/lecturer/dashboard) | Active session controls, present/late/absent counters |
| **Timetable** | [http://localhost:3000/lecturer/timetable](http://localhost:3000/lecturer/timetable) | Weekly calendar & scheduled teaching slots |
| **Course Classes** | [http://localhost:3000/lecturer/classes](http://localhost:3000/lecturer/classes) | Assigned course classes and student rosters |
| **Students Directory**| [http://localhost:3000/lecturer/students](http://localhost:3000/lecturer/students) | Enrolled students & biometric registration status |
| **Disputes** | [http://localhost:3000/lecturer/disputes](http://localhost:3000/lecturer/disputes) | Student attendance appeals review & approval |
| **Settings** | [http://localhost:3000/lecturer/settings](http://localhost:3000/lecturer/settings) | Lecturer preferences & security options |

---

### 4.3 Administrator Portal (`/admin/*`)
System-wide configuration, academic entities, and security policies:

| Page | Localhost URL | Purpose |
|---|---|---|
| **Dashboard** | [http://localhost:3000/admin/dashboard](http://localhost:3000/admin/dashboard) | System metrics, user counts, system health |
| **User Management** | [http://localhost:3000/admin/users](http://localhost:3000/admin/users) | CRUD operations on Students, Lecturers, Admins |
| **Subjects Catalog** | [http://localhost:3000/admin/subjects](http://localhost:3000/admin/subjects) | Academic courses and curriculum catalogue |
| **Classes Management**| [http://localhost:3000/admin/classes](http://localhost:3000/admin/classes) | Academic class sections & lecturer assignments |
| **Class Setup Wizard**| [http://localhost:3000/admin/setup-class](http://localhost:3000/admin/setup-class) | Step-by-step timetable and schedule generation |
| **Rooms & Geofencing**| [http://localhost:3000/admin/rooms](http://localhost:3000/admin/rooms) | Room GPS coordinates & geofence radius settings |
| **Campus Subnets** | [http://localhost:3000/admin/network](http://localhost:3000/admin/network) | Authorized IP CIDR subnets (Wi-Fi validation) |
| **System Settings** | [http://localhost:3000/admin/settings](http://localhost:3000/admin/settings) | Global configurations & parameter tuning |

---

## ⚙️ 5. Backend REST API & Realtime Streams (Port 3001)

### Documentation & Endpoints
- **Swagger Documentation:** [http://localhost:3001/api/docs](http://localhost:3001/api/docs)
- **Base Endpoint:** `http://localhost:3001/api`

### Core Pipeline Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/login` | Authenticates credentials and sets `HttpOnly` JWT cookie |
| `GET` | `/api/auth/me` | Retrieves current user context from active session |
| `POST` | `/api/attendance/check-in` | Submits photo, GPS, and IP into BullMQ async queue |
| `GET` | `/api/attendance/jobs/:jobId/events` | SSE stream for real-time 3-layer verification feedback |
| `GET` | `/api/attendance/sessions/:id/live` | SSE stream for lecturer live attendance board |
| `GET` | `/api/attendance/jobs/:jobId/status` | Polling fallback for check-in job resolution |

---

## 🤖 6. AI Inference Service (Port 8000)

Stateless biometric service running InsightFace (Face Recognition) and MiniFASNetV2 (Anti-Spoofing):

| Feature | URL | Description |
|---|---|---|
| **Interactive Docs** | [http://localhost:8000/docs](http://localhost:8000/docs) | Swagger UI for testing face extraction & match |
| **ReDoc Reference** | [http://localhost:8000/redoc](http://localhost:8000/redoc) | Clean specification document |
| **Health Check** | [http://localhost:8000/health](http://localhost:8000/health) | Validates ONNX runtime and models status |

### Key API Endpoints
- `POST /face/extract` — Extracts 512-dimensional normalized embedding from cropped 1:1 image.
- `POST /verify/compare` — Computes cosine similarity between embeddings or face images with anti-spoofing score.

---

## 🗄️ 7. Database & Infrastructure Connections

Direct connection strings for database IDEs (DBeaver, TablePlus, pgAdmin, RedisInsight):

| Service | Port | Protocol | Direct Connection URI |
|---|:---:|:---:|---|
| **PostgreSQL 18** | `5432` | TCP | `postgresql://admin:123456@localhost:5432/smart_attendance_db` |
| **Redis 7** | `6379` | TCP | `redis://localhost:6379` |

---

## 📱 8. Mobile Camera & Geofencing Testing Instructions

Follow these steps to test the real-world attendance experience on your mobile phone:

1. Connect your mobile phone to the **same Wi-Fi network** as your laptop (`<DEV_HOSTNAME>`).
2. Verify `backend/.env` contains `ALLOWED_ORIGIN=http://localhost:3000,http://<LAN_IP>:3000`.
3. Open your mobile browser (Safari on iOS or Chrome on Android).
4. Navigate to: **`http://<LAN_IP>:3000/login`**
5. Sign in with:
   - **Username:** `stu_2211001` (or `stu_minhnghia`)
   - **Password:** `SeedPass@2025`
6. Tap the active class session button on the Dashboard to launch the check-in interface with camera & GPS verification.

---

## 🔄 9. Real-Time Development Mode (Hot-Reload Workflow)

By default, the entire stack runs in **Production Mode** inside Docker containers (compiled, standalone, high performance). If you need to **edit code in real time** with instant browser refresh (Hot-Reload), use the hybrid workflow below:

### 9.1 Step 1 — Stop Frontend & Backend Containers
Keep the heavy database, cache, and AI services running in Docker, while freeing up ports `3000` and `3001` for host development:

```bash
docker compose stop frontend backend
```

> **Active in Docker:** `vector-geo-db` (5432), `attendance-redis` (6379), `smart-attendance-ai` (8000).  
> **Available for Local Dev:** Port `3000` (Next.js) and Port `3001` (NestJS).

---

### 9.2 Step 2 — Start Backend in Watch Mode (Terminal 1)

```bash
cd backend
npm run start:dev
```
* **Hot-Reload:** Modifying any TypeScript file in `backend/src/` automatically triggers recompilation within 1–2 seconds.

---

### 9.3 Step 3 — Start Frontend with Fast Refresh (Terminal 2)

```bash
cd frontend
npm run dev
```
* **Fast Refresh (Turbopack):** Editing React components, pages, or Tailwind CSS immediately updates in the browser without manual page reload.

---

### 9.4 Step 4 — Return to Full Docker Deployment Mode
When development is complete and you want to test the full production containerized stack:

1. Stop both local dev processes in Terminal 1 and Terminal 2 (`Ctrl + C`).
2. Rebuild and launch the full container stack:
   ```bash
   docker compose up -d --build
   ```
   Docker will re-bundle the latest code changes and restart all 5 services cleanly.
