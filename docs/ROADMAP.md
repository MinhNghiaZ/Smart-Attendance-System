> 🌐 Language: **English** | [Tiếng Việt](vi/ROADMAP.md)

# Phase-2 Technical & Research Roadmap

Prioritized continuation backlog for the successor EIU team taking over **Smart Attendance System v1.0**. Each track builds directly on verified v1.0 measurements and findings from the 4-session campus pilot.

---

## Priority Overview

| Track | Priority | Scope | Key Outcome |
| --- | --- | --- | --- |
| **Track 1** | **P0 (Immediate)** | Zero-Trust Edge, Config & Asset Self-Hosting | Close exposed host ports, harden proxy IP trust, self-host MediaPipe WASM, add `system_configurations` admin UI |
| **Track 2** | **P1 (Core Security)** | Revocable Per-User Biometric Templates (`matrix_version = 2`) | ISO/IEC 24745 unlinkability & single-user revocation via 3-layer HKDF-SHA256 FWHT |
| **Track 3** | **P1 (AI Performance)** | 2-vCPU AI Optimization & Glare-Resilient PAD | Mixed-Precision Static INT8 (QDQ), crop-aware `DET_SIZE`, CLAHE glare fix, ISO/IEC 30107-3 evaluation |
| **Track 4** | **P2 (Campus Integration)** | Institutional Integration & Quality Gates | Moodle/SIS sync, early absence-risk alerts, multi-floor GPS audit, live-DB CI E2E |

---

## Track 1 — P0: Zero-Trust Edge & Operational Hardening

1. **Production Compose Override (`docker-compose.prod.yml`):**
   - Remove host `ports:` bindings from `backend` (`3001`), `db` (`5432`), and `redis` (`6379`).
   - Bind `frontend` to `127.0.0.1:3000:3000` so external clients must traverse Nginx + Cloudflare.
2. **Trusted Proxy CIDR Validation in `getClientIp()`:**
   - Restrict `CF-Connecting-IP` / `X-Forwarded-For` header parsing strictly to verified upstream proxy CIDRs (`backend/src/common/utils/client-ip.util.ts`) to prevent spoofing if a request ever reaches the app directly.
3. **Self-Hosted MediaPipe BlazeFace Assets & Strict CSP:**
   - Copy MediaPipe WASM/model binaries into `frontend/public/` instead of fetching from an external CDN; tighten Content Security Policy headers.
4. **Admin Config API & UI:**
   - Add an Admin-only REST controller + UI tab for `system_configurations` (currently DB-managed; invalidates Redis key `config:face_recognition.min_confidence` on update).

## Track 2 — P1: Revocable Per-User Biometric Templates (`matrix_version = 2`)

### Problem in v1.0
`OrthogonalTransformService` (`backend/src/common/crypto/orthogonal-transform.service.ts`) applies one **global** `512×512` orthogonal matrix `matrix_v1.bin` to every student. That protects against raw database leaks, **but** prevents per-user revocation and cross-application unlinkability (ISO/IEC 24745).

### Recommended Design: 3-Layer HKDF-SHA256 Randomized Walsh-Hadamard Transform (FWHT)
For each student `u` with a unique per-user salt/key `k_u` derived via `HKDF-SHA256(master_secret, user_id || salt || version=2)`:

$$M_u = P_u \, D_3 \, H \, D_2 \, H \, D_1$$

where `H` is the normalized 512-point Walsh-Hadamard matrix ($H^T H = I_{512}$, $O(d \log d)$ butterfly transform — no 2 MB matrix file per user), $D_1, D_2, D_3$ are secret diagonal sign matrices ($\pm 1$), and $P_u$ is a secret coordinate permutation.

**Verified Mathematical Properties (300 random 512-d trials):**
- **1:1 cosine preservation error:** `~2.22e-16` (effectively exact — zero recognition accuracy loss).
- **Non-invertibility without `k_u`:** $\cos(x, M_u x)$ mean **`+0.0001`**, std **`0.0441`**.
- **Cross-user / cross-revocation unlinkability:** $\cos(M_1 x, M_2 x)$ mean **`-0.0019`**, std **`0.0431`**.
- **Database compatibility:** Uses existing `student_profile.matrix_version` column (`1 → 2`) for zero-downtime dual-version migration!

> [!CAUTION]
> **Mathematical Pitfall to Avoid:** Do **NOT** use a small number of Householder reflections (e.g., $k = 8$) in $\mathbb{R}^{512}$ as a cancelable transform. $k = 8$ reflections leave a `504`-dimensional subspace completely invariant ($\cos(x, M_u x) \approx 0.9698$, cross-key $\cos(M_1 x, M_2 x) \approx 0.9391$), offering almost no unlinkability or revocation security.

## Track 3 — P1: 2-vCPU AI Optimization & Glare-Resilient PAD

1. **Mixed-Precision Static INT8 (QDQ) Quantization:**
   - Quantize `SCRFD` detection and `ArcFace` recognition ONNX models using representative calibration images, targeting **x86-64 SIMD (`AVX2` / `AVX-VNNI` via ONNX Runtime MLAS)** — verify actual CPU flags on the target server with `lscpu` before claiming VNNI speedups.
   - Keep `MiniFASNetV2.onnx` in **FP32** if INT8 degrades `APCER`/`BPCER`/`ACER`.
2. **Crop-Aware `DET_SIZE` & Thread Tuning:**
   - Benchmark reducing `DET_SIZE` from `(640, 640)` to `(320, 320)` on already 1:1 cropped client uploads.
   - Tune `ORT_INTRA_OP_NUM_THREADS` and `UVICORN_WORKERS` specifically on the 2-vCPU production VM (`cit-sas`) rather than extrapolating from 12-thread dev laptops.
3. **Glare-Resilient Eyewear Handling & Formal PAD Evaluation:**
   - Evaluate CLAHE / adaptive gamma preprocessing to mitigate harsh classroom screen/glasses glare before considering any eyewear warning.
   - Run formal **ISO/IEC 30107-3** testing reporting `APCER`, `BPCER`, and `ACER` across printed photos, OLED/LCD replay attacks, prescription glasses, and low-light captures.
   - Optionally explore lightweight client-triggered **challenge-response liveness** (blink / slight head turn) to defend against virtual-camera renaming and real-time deepfakes.

## Track 4 — P2: Institutional Integration & Engineering Excellence

- **Moodle / SIS Synchronization:** Automated class roster enrollment sync and end-of-semester attendance gradebook export via official university APIs.
- **Early Absence-Risk Alerts:** Automated email/dashboard warnings when a student approaches institutional absence thresholds (e.g., 15–20% missed sessions).
- **Adjacent-Room / Multi-Floor GPS Diagnostics:** Measure and audit multi-floor classroom geofence overlap (GPS alone cannot distinguish vertical floors).
- **CI Quality Gates:** Add a PostgreSQL 18 + Redis 7 service container job in GitHub Actions to run `backend/npm run test:e2e`, plus full-repo ESLint and TypeScript strict checks.
- **Clean Repo Export:** Before publishing publicly, audit git history for legacy test images/dumps and consider publishing a clean squashed handover snapshot.
