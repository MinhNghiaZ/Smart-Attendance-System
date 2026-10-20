# Face Mask Detection & Anti-Spam Registration Architecture — Implementation Walkthrough

> **Document:** Biometric Occlusion Guard & Anti-Spam UX Architecture  
> **Directory:** `ContextRecord/mask-detection-and-anti-spam-registration.md`  
> **Target Audience:** Engineering Team, Evaluators, Reviewers  
> **Status:** ✅ Completed, Built & Verified in Docker Production Stack  
> **Date:** October 20, 2026  

---

## 1. Executive Summary & Problem Context

### 1.1 The Biometric Occlusion Challenge
In facial recognition attendance systems (utilizing InsightFace / ArcFace embeddings), subjects wearing surgical, fabric, or KN95 face masks present two critical system failure modes:
1. **Compromised Enrollment (Registration Poisoning)**: If a student registers their facial biometric profile while wearing a mask, the 512-dimensional embedding captures primarily upper-face and periocular features. Subsequent recognition attempts without a mask or with a different mask result in recurring false rejections.
2. **Ambiguous Check-in Rejections**: During class check-in, if a student with an authentic unmasked registration attempts to verify while wearing a mask, the cosine similarity between embeddings frequently falls below the verification threshold (`0.68`). Without mask classification, the student receives a generic "Face Mismatch" error, causing frustration and support escalations.

### 1.2 The Auto-Capture Spam & Rate-Limit Lockout Race Condition
Following initial mask detection rollout, testing uncovered an aggressive edge-case loop on the student face registration PWA (`/student/face-register`):
1. **Rapid Auto-Capture Loop**: The PWA utilizes MediaPipe Face Mesh client-side to detect face stability. When the face remains steady for 1.5 seconds, it automatically captures a 1:1 cropped frame and posts it to `POST /biometrics/register`.
2. **Immediate Error Cycle**: If the student was wearing a mask, the backend rejected the request with `400 Bad Request` (`MASK_DETECTED`). However, the client immediately reset to scanning mode. Because the student was still wearing the mask, the camera re-captured and dispatched another request in ~1.5s.
3. **Throttler Cascade**: The backend throttler originally enforced a strict limit of 3 requests per 60 seconds (`@Throttle({ default: { limit: 3, ttl: 60_000 } })`). Three rapid re-captures exhausted the quota in ~4.5 seconds.
4. **False Lockout**: By the time the student realized the error and physically removed the mask, their subsequent valid attempt was blocked by HTTP 429 (`Too Many Requests`), locking them out for up to 60 seconds.

---

## 2. Architectural Decisions & Design Rationale

### Decision 1: AI Service Inference vs. Client-Side WASM
- **Decision**: Perform mask classification within the isolated AI Inference Service (`smart-attendance-ai`) using an ONNX MobileNetV2 classifier, rather than loading a TensorFlow.js or ONNX Web model on the mobile browser.
- **Rationale**:
  - Keeps the student PWA bundle lightweight and fast on low-end mobile devices without memory bloat or WebGL shader initialization lags.
  - Guarantees single-source-of-truth security: client-side models can be bypassed or tampered with; server-side gating ensures no masked face embedding can ever enter the PostgreSQL vector database.

### Decision 2: Hard Block on Registration vs. Soft Feedback on Check-in
- **Registration (`POST /biometrics/register`) — Hard Block**:
  - Gated at the entry boundary. If `mask_score >= MASK_THRESHOLD_REGISTER` (default `0.80`), the request is immediately aborted with `MASK_DETECTED`. No embedding is generated, transformed, or stored.
- **Check-in (`POST /attendance/check-in`) — Soft Diagnostic Reason**:
  - Normal ArcFace feature extraction and cosine distance search run first. If recognition passes, attendance is granted.
  - If recognition fails (`FACE_RECOGNITION_BELOW_THRESHOLD`), the system checks if `mask_score >= MASK_THRESHOLD_CHECKIN` (default `0.70`). If true, the rejection diagnostic is tagged as `MASK_DETECTED`. This gives clear feedback ("Vui lòng tháo khẩu trang để điểm danh") without risking false-positive rejection of valid students whose faces match despite partial occlusion.

### Decision 3: Option B — Halt Auto-Capture on Error with Manual Retry
- **Decision**: When an error occurs (such as `MASK_DETECTED` or `LIVENESS_FAILED`), immediately halt the MediaPipe detection loop and display an overlay with a prominent **"Thử lại" (Retry)** button.
- **Rationale**:
  - Eliminates the infinite auto-capture loop and request spam.
  - Hands control back to the student, giving them all the time needed to remove their mask, wipe their camera lens, or adjust lighting.
  - Only when the student explicitly taps "Thử lại" is the error cleared and the 1.5s stabilization countdown re-engaged.

### Decision 4: Throttler Limit Optimization
- **Decision**: Increase the rate limit from 3 requests/minute to **10 requests / 60 seconds** on both `POST /biometrics/register` and `POST /attendance/check-in`.
- **Rationale**: Provides adequate headroom for multiple attempts during initial deployment and classroom peak hours without compromising denial-of-service resilience.

---

## 3. End-to-End Implementation

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             MOBILE PWA (Next.js 16)                         │
│                                                                             │
│  [Camera Viewfinder] ──> [MediaPipe Mesh (1.5s)] ──> [Crop 1:1 JPEG]        │
│          ▲                                                    │             │
│          │                                          POST /biometrics/register
│          │ (User taps "Thử lại")                              ▼             │
│  [Error Overlay / Halted] <── [400 MASK_DETECTED] ──────────────────────────┤
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                             CORE BACKEND (NestJS 11)                        │
│                                                                             │
│  1. Check Throttler: Limit 10 req / 60s                                     │
│  2. Forward image to AI Service: POST /verify                               │
│  3. If mask_score >= 0.80: Throw BadRequestException('MASK_DETECTED')       │
│  4. Else: Matrix Orthogonal Transform ──> Save vector to PostgreSQL pgvector│
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         AI INFERENCE SERVICE (FastAPI)                      │
│                                                                             │
│  1. InsightFace SCRFD: Face Detection + Bounding Box Clamping               │
│  2. Expand BBox margin (+15%) & Crop face ROI                               │
│  3. ONNX MobileNetV2: RGB, (x/127.5 - 1.0) ──> Softmax [mask, no_mask]       │
│  4. Return mask_score + liveness + 512D ArcFace embedding                   │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Code Changes by Service

### 4.1 AI Service (`ai-service/`)
- **`services/mask_engine.py`**:
  - Implemented `MaskDetectionEngine` with ONNX Runtime session.
  - Dynamically inspects input/output tensor shapes and names (`session.get_inputs()[0].name`).
  - Preprocesses cropped face ROIs: RGB color order, resized to 224x224, normalized to `[-1.0, 1.0]`.
  - Performs startup validation with dummy tensor inference and SHA-256 integrity checks.
- **`services/face_verifier.py`**:
  - Clamps SCRFD bounding box coordinates to image dimensions to prevent out-of-bounds crops.
  - Calculates `mask_score` and determines `mask_detected = bool(mask_score >= threshold)`.
  - Injects `mask_score` and `mask_detected` into the `/verify` response payload.

### 4.2 Backend Core (`backend/`)
- **`src/config/biometrics.config.ts`**:
  - Added configurable environment variables:
    - `MASK_DETECTION_ENABLED` (boolean, default: `true`)
    - `MASK_THRESHOLD_REGISTER` (number, default: `0.80`)
    - `MASK_THRESHOLD_CHECKIN` (number, default: `0.70`)
- **`src/biometrics/biometrics.service.ts`**:
  - Validates `verifyResult.maskScore` on enrollment.
  - Throws `BadRequestException` with error code `MASK_DETECTED` when exceeding threshold.
- **`src/attendance/attendance.service.ts`**:
  - Integrated soft mask reason diagnosis when ArcFace distance fails check-in.
- **`src/biometrics/biometrics.controller.ts` & `src/attendance/attendance.controller.ts`**:
  - Upgraded `@Throttle({ default: { limit: 10, ttl: 60_000 } })` to permit 10 attempts per minute.

### 4.3 Frontend PWA (`frontend/`)
- **`src/app/(mobile)/student/face-register/_hooks/index.ts`**:
  - Added `handleRetry = useCallback(() => setError(null), [])`.
  - Handled HTTP 429 (`TOO_MANY_REQUESTS` / status 429) mapping to localized string `t('tooManyRequests')`.
  - Exported `handleRetry` alongside existing registration state.
- **`src/app/(mobile)/student/face-register/_components/CameraFrame.tsx`**:
  - Added `error?: string | null` and `onRetry?: () => void` to props interface.
  - Intercepted auto-capture condition:
    ```typescript
    const autoCaptureEnabled =
      isCameraReady && !isCapturing && !error && !cameraError && !virtualCameraBlocked;
    ```
  - Paused the 100ms MediaPipe detection interval when `Boolean(error)` is active.
  - Rendered a blurred dark backdrop over the viewfinder with `PiWarning`, the error description, and a button triggering `onRetry`.
  - Replaced the bottom capture pulse indicator with an action button for "Thử lại".
- **`src/app/(mobile)/student/face-register/page.tsx`**:
  - Destructured `handleRetry` from `useFaceRegister` and bound it to `CameraFrame`.
- **`src/locales/vi/common.json` & `src/locales/en/common.json`**:
  - Added `tooManyRequests` and `retry` translations.

---

## 5. Verification & Deployment

### 5.1 Automated Test Execution
1. **TypeScript Type-Check (`frontend/`)**:
   - `npx tsc --noEmit` exited with code `0` (Zero compiler errors).
2. **Backend Unit & Integration Suite (`backend/`)**:
   - `npm test` executed across all NestJS modules:
   - **Result**: `33 passed, 33 total test suites | 339 passed, 339 total tests`.

### 5.2 Containerized Multi-Service Deployment
Both affected production containers were rebuilt and deployed via Docker Compose:
- **`attendance-frontend`**:
  ```bash
  docker compose up -d --build frontend
  ```
  - Rebuilt Next.js 16 standalone bundle with Turbopack dev cache.
  - Container status: `Up (Port 3000 -> 3000)`.
- **`attendance-backend`**:
  ```bash
  docker compose up -d --build backend
  ```
  - Rebuilt NestJS production container; verified database connections, Redis pub/sub, and Swagger documentation on port 3001.
  - Container status: `Up (Port 3001 -> 3001)`.

---

## 6. Testing & Operational Guide for Evaluators

1. **Hard Refresh Browser**:
   - Open Chrome / Safari on mobile or desktop and navigate to `http://localhost:3000/student/face-register`.
   - Perform a hard refresh (`Ctrl + Shift + R` or `Ctrl + F5`) to invalidate stale PWA client scripts.
2. **Mask Rejection Test**:
   - Wear a surgical or cloth face mask and align your face in the viewfinder.
   - After 1.5s, the system captures the frame and sends it to the backend.
   - **Expected Result**: 
     - The registration fails with message: *"Phát hiện khẩu trang hoặc vật che mặt. Vui lòng tháo khẩu trang và thử lại."*
     - The camera **immediately freezes auto-scanning**. No repeated requests are sent.
     - A dark blur appears over the video feed with the "Thử lại" button.
3. **Recovery & Success Test**:
   - Remove the face mask completely.
   - Tap the **"Thử lại"** button on screen.
   - The camera immediately resumes scanning; after 1.5s of steady alignment, it captures and completes face enrollment successfully.
   - Quota limit (10 requests/min) ensures no false HTTP 429 lockouts occur.
