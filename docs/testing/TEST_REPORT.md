> 🌐 Language: **English** | [Tiếng Việt](../vi/TEST_REPORT.md)

# Testing, Benchmark & Campus Pilot Report

Verified quality, performance, simulation, and field-pilot summary for **Smart Attendance System v1.0**.
*(Legacy August 2026 pre-optimization benchmarks are archived under [`docs/archive/benchmarks/`](../archive/README.md) and must not be cited as current numbers.)*

---

## 1. Automated Test Suite Baseline (HEAD)

| Layer | Framework / Scope | Result | Key Metrics / Notes |
| --- | --- | --- | --- |
| **Backend Unit** | Jest (`backend/src/**/*.spec.ts`) | **`555` PASS** | `83.48%` line coverage baseline |
| **Backend E2E / Integration** | Supertest + live PostgreSQL 18 + Redis 7 (`backend/test/`) | **`72` PASS** | Auth rotation, RBAC, IDOR, PostGIS, pgvector, UUIDv7, disputes |
| **Frontend Unit & Hooks** | Vitest + React Testing Library | **`115` PASS** | Bilingual errors, validators, `api-client` refresh queue, camera guards, GPS retry |
| **AI Service Unit** | Python `unittest` (`ai-service/tests/`) | **`28` specs** | API contract, `X-AI-Service-Key`, mask, orientation, ONNX engines *(3 optional local-photo tests skip without `ai-service/data/`)* |
| **Total Core Automated** | **4 suites** | **`770` tests** | Runs in CI except live-DB E2E |
| **Playwright CI Visual/Camera** | Chrome (`e2e/checkin-result.visual.spec.ts`, `e2e/checkin-camera.visual.spec.ts`) | **`26` test cases** | No DB/AI/real camera needed; artifacts retained 7 days in CI |
| **Playwright Full Roles E2E** | Chrome (`e2e/full-roles-ui.spec.ts`) | **23 screens / 3 roles** | Requires live backend + seeded DB |

> **Historical note:** The sunglasses occlusion heuristic and its error code `SUNGLASSES_DETECTED` were removed on **2026-11-18** after Pilot Session 3.

## 2. HTTP Concurrency & Rate-Limiting Load Test (`tests/load/load-test.mjs`)

**Result: `1,150` concurrent requests — `0.00%` HTTP 5xx errors.**

| Scenario | Requests | Concurrency | Throughput | p50 | p95 | 5xx | Outcome |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| 1. Morning Dashboard Burst (3 roles) | `200` | `50` | `159.2 req/s` | `231.72 ms` | `545.83 ms` | `0.00%` | `200 OK: 200` |
| 2. History, Timetable & Rooms | `300` | `100` | `181.9 req/s` | `475.45 ms` | `1,044.78 ms` | `0.00%` | `200 OK: 300` |
| 3. Mixed Peak (Backend + PostGIS + AI Health) | `500` | `150` | `239.3 req/s` | `416.84 ms` | `1,734.79 ms` | `0.00%` | `200 OK: 500` |
| 4. Single-IP Burst / Rate-Limiter | `150` | `150` | `337.2 req/s` | `398.73 ms` | `411.34 ms` | `0.00%` | `200 OK: 100`, **`429: 50`** |

## 3. Database Layer Benchmarks (PostgreSQL 18)

- **PostGIS Geofencing (`ST_DWithin` geography, 100 iterations):** median **`1.28 ms`**, p95 `3.05 ms` (planner execution `0.044 ms`).
- **pgvector HNSW (`m=16, ef_construction=64`, 512-d cosine `<=>`):**

| Dataset Scale (`N`) | Median (`p50`) | `p95` |
| :---: | :---: | :---: |
| `1,000` vectors | **`1.38 ms`** | `2.03 ms` |
| `5,000` vectors | **`3.31 ms`** | `5.73 ms` |
| `10,000` vectors | **`4.33 ms`** | `5.58 ms` |

## 4. Optimized AI Service Scaling & BullMQ Ingestion

Measured after pruning `buffalo_l` (`allowed_modules=["detection", "recognition"]`) and offloading inference to `run_in_threadpool` (`N = 30` requests per tier, 12-thread CPU host):

| Concurrency (`C`) | Throughput (`req/s`) | Median (`p50`) | Note |
| :---: | :---: | :---: | --- |
| `C = 1` | **`1.34 req/s`** | `728 ms` | Legacy pre-opt baseline was `~1.0 req/s` |
| `C = 2` | **`2.38 req/s`** | `830 ms` | Threadpool parallelization |
| `C = 4` | **`3.92 req/s`** | `997 ms` | Near-linear CPU scaling |
| `C = 8` | **`5.29 req/s`** | `1,327 ms` | Peak host throughput (vs `~1.0 req/s` pre-opt) |

**BullMQ HTTP `202 Accepted` Ingestion (`POST /attendance/check-in`):** At **`C = 50`** simultaneous students, median ingestion latency is **`251 ms`** (`179.9 req/s`), decoupling user response time from CPU-bound AI inference.

> **Important:** The AI scaling numbers above were measured on a **12-thread host CPU**, not on the 2-vCPU `cit-sas` VM. Re-benchmark directly on the target VM before extrapolating production capacity (see [`docs/ROADMAP.md`](../ROADMAP.md) Track 3).

## 5. Dec 10, 2026 Full-AI 600-Student Simulation

Full report: [`LIVE_SIMULATION_REPORT.md`](LIVE_SIMULATION_REPORT.md).
- **Scale:** `600` distinct faces / `600` student accounts / `4` classes × `150` students (`faceValidationEnabled = true` throughout).
- **Volume:** `1,846` HTTP requests, **`1,220` real AI inferences** (`692` registration + `528` check-in waves).
- **Duration & Reliability:** **`423.28 s` (`7m 3.3s`)**, HTTP 202 ingestion `p50 = 73 ms`, **`0` 5xx errors**.

## 6. 4-Session Live EIU Campus Pilot

Real classroom deployment across 2 EIU classes (`63 + 34 = 97` enrolled student seats):
- **Attendance volume:** `156` attending student-sessions; **`375` Layer-3 biometric captures**.
- **Web self-check-in rate:** **`85.4%` → `92.9%`** (Session 1 → Session 4).
- **Average captures per Layer-3 pass:** **`3.69×` → `1.58×`** (after fixing iOS camera/GPS permissions, compact-screen UI layout, and removing the sunglasses check after Session 3).
- **GPS distribution:** **`93.93%`** inside `50 m` geofence radius; median distance **`4.56 m`**.
- **Off-campus fraud test (Session 4):** Remote attempt outside campus CIDR was blocked immediately at Layer 1 (`IP_NOT_ALLOWED`).

## 7. Running Verification Commands

See [`README.md`](../../README.md#testing--ci) and [`quality-gates.md`](quality-gates.md).
