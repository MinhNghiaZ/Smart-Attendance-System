> Cập nhật 2026-11-18: Kiểm tra kính râm đã được gỡ khỏi hệ thống. Các mô tả/kết quả về kính râm bên dưới là dữ liệu lịch sử, không còn là yêu cầu hoặc hành vi hiện tại.

# Design Document: Real-World Deployment UX Refinements (Smart Attendance System)

**Date:** 2026-11-11  
**Status:** Approved  
**Topic:** Attendance Check-in UX, Biometric Auto-Registration & Approval Queue, GPS Accuracy Guidance, Relaxed Verification Rules  

---

## 1. Intent and The Why

Following real-world deployment testing on campus, several friction points were identified in the student and lecturer check-in workflows:
1. **Unnecessary Onboarding Friction:** Students logging in for the first time were forcibly redirected to a standalone face registration page (`/student/face-register`). This forced a disjointed two-step process before they could attend class.
2. **Mobile GPS Ambiguity:** On modern mobile OS (iOS 14+, Android 12+), users frequently select "Approximate Location" (Vị trí tương đối) when prompted by the browser. This results in GPS coordinates hundreds of meters off, causing check-in rejections even when the student is seated in the classroom. Browsers cannot programmatically force-reopen the system location prompt once approximate access is granted.
3. **Rigid 3-Factor Requirement:** The original pipeline required 100% pass across all 3 layers (IP, GPS, Face). In real-world environments, minor GPS jitter or indoor shielding shouldn't mark a student absent when they are on campus Wi-Fi and pass face recognition.
4. **Face Verification Edge Cases:** When lighting, angles, or genuine physical changes cause face mismatch, students were blocked with no graceful in-app recovery path without manual lecturer intervention.

### Proposed Solution
- **Zero-Friction Auto-Registration:** When a student without face biometrics checks in, their first check-in automatically registers their face (after anti-spoofing liveness check) and marks them present in one seamless action.
- **Relaxed Multi-Factor Rule:** Strict campus IP is mandatory. If IP passes and Face passes, the student is marked Present (with an informational warning if GPS was inaccurate).
- **Proactive GPS Precision Guidance:** An educational modal guiding the student on how to enable "Precise Location" in browser settings when GPS fails and guidance is needed.
- **Flexible Retry & Re-registration:** After just 1 failed face retry (2 total attempts), display a prominent "Đăng ký lại khuôn mặt" (Request Face Re-registration) button while still allowing further retries if the student prefers.
- **Temporary Present with Lecturer Live Approval Queue:** Submitting a face re-registration temporarily marks the student `present` with `[PENDING_FACE_REVIEW]`. A real-time popup queue appears on the lecturer's live attendance dashboard with side-by-side photo comparison (registered reference vs. check-in capture), allowing the lecturer to Approve (overwriting face profile) or Reject (marking Absent).
- **Post-Session Inaction Policy:** If a lecturer does not review a re-registration request during the live session, the student permanently stays `present` with the pending flag. The lecturer can review, approve, or reject this record from the class attendance history at any time.
- **Anti-Bypass Guard:** The backend strictly verifies that a student has an existing face profile and at least one prior failed check-in in the session before accepting `isReRegistration: true`.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Zero-Friction First Check-in:** Check in and register biometrics in a single action for students with `student_profile.face_embedding IS NULL`.
- **IP Protection:** Campus IP remains mandatory for all check-ins and auto-registrations.
- **Adaptive Multi-Factor Rule:** Pass IP + Pass Face = Present (GPS inaccuracies recorded as telemetry warnings without failing the check-in).
- **Early Re-registration Trigger:** Show "Đăng ký lại khuôn mặt" immediately after 1 failed retry (attempt 2), avoiding student frustration.
- **Lecturer Live Queue:** Real-time SSE alert + modal queue allowing lecturers to review side-by-side face comparisons during class with 1 click.
- **High-Accuracy GPS Guidance:** Visual modal instructing students how to switch from "Approximate" to "Precise" location when GPS issues occur.

### Non-Goals
- Bypassing campus network security: Check-ins from unauthorized external IPs remain strictly blocked.
- Eliminating anti-spoofing: Anti-spoofing (MiniFASNetV2 liveness score ≥ 0.70), mask detection (< 0.70/0.80), and sunglasses detection (< 0.65) remain fully enforced for all face submissions.
- Replacing existing manual attendance overrides: Lecturers can still manually mark students as Present, Late, Absent, or Excused at any time.

### Anti-Goals
- Do not annoy or disrupt students who already succeeded (e.g. do not show blocking GPS modals when IP and Face already passed).
- Do not force the lecturer to navigate away from the live class monitor to a separate tab (e.g., Disputes) to approve face updates.
- Do not store unencrypted biometric images on the server or leak plaintext coordinates.

---

## 3. Constraints

- **PostgreSQL 18 + PostGIS + pgvector:** Vector embeddings (`vector(512)`) and geography points (`geography(Point,4326)`) are Unsupported types in Prisma 7; operations touching them must use `$queryRaw` / `$executeRaw`.
- **Cryptographic Security:** Reference images stored in `storage/biometrics/` and attendance snapshots in `storage/attendance/` must be encrypted using AES-256-GCM. Face embeddings must be transformed via the secret orthogonal matrix ($M \times e$).
- **Browser Geolocation API:** Modern browsers do not provide an API to re-trigger the OS permission prompt if the user previously selected "Approximate Location"; user action via browser site settings is required.
- **Realtime Infrastructure:** Live updates must utilize the established SSE channel (`/attendance/sessions/:sessionId/live`) backed by Redis pub/sub.

---

## 4. Approaches Considered

### Approach 1 (Chosen): Integrated Realtime SSE Event + Live Review Queue Modal on Lecturer Class Screen
- **How it works:**
  - When re-registration is submitted, `AttendanceProcessor` updates `attendance.status = present` and `attendance.note = '[AUTO] PENDING_FACE_REVIEW'`, then publishes `face-reregister-pending` to the Redis channel.
  - The lecturer's `AttendanceTable` receives this event via SSE and automatically pops up a review dialog/banner.
  - If multiple students submit requests, the modal displays a queue (`1 of N`) with side-by-side photo comparison:
    - Left: Current stored reference image (`/biometrics/image/:studentId`).
    - Right: Newly captured check-in image (`/attendance/:attendanceId/image`).
  - Actions:
    - **Approve:** Backend overwrites `student_profile` with the new embedding and encrypted image, updates note to `[FACE_APPROVED]`, keeps status `present`.
    - **Reject:** Backend updates attendance to `status = absent`, note `[FACE_REJECTED]`.
- **Trade-offs:** Seamless in-class experience. No page reloads or navigation required.

### Approach 2 (Rejected): Routing through Attendance Disputes Module
- **How it works:** Re-registration requests create rows in `attendance_disputes`, requiring lecturers to navigate to `/lecturer/disputes` to inspect and resolve them.
- **Why rejected:** Highly disruptive to the lecturer during active teaching; breaks the real-time flow of the live class attendance dashboard.

---

## 5. Detailed System Design & Architecture

### 5.1 Verification Logic & Rules Matrix

| Condition | IP Check | GPS Range | Face Match | Final Status | Note / Telemetry | UI Experience |
|---|---|---|---|---|---|---|
| **First-Time (No DB Face)** | Pass | Pass / Deviated | Liveness Pass (No comp.) | `present` / `late` | `[FIRST_TIME_AUTO_REGISTER]` | Auto-registers face vector + image. Check-in success! |
| **Normal: Standard Pass** | Pass | Pass | Pass (≥ 0.65) | `present` / `late` | Standard | Success screen. |
| **Normal: Soft GPS Warning** | Pass | Deviated / Low Acc | Pass (≥ 0.65) | `present` / `late` | `[WARNING] OUT_OF_RANGE` | Success screen + non-blocking badge: "GPS chưa chính xác". |
| **Normal: Face Mismatch 1** | Pass | Any | Fail (< 0.65) | In-progress | Retrying | Camera view shows "Không khớp khuôn mặt. Vui lòng thử lại." (Attempt 1/3). |
| **Normal: Face Mismatch 2** | Pass | Any | Fail (< 0.65) | In-progress | Retrying | Camera view shows retry button AND "Đăng ký lại khuôn mặt" button. |
| **Normal: Re-registration** | Pass | Any | Liveness Pass (New photo) | `present` / `late` (Temp) | `[AUTO] PENDING_FACE_REVIEW` | "Tạm tính có mặt (Chờ GV duyệt)". Triggers popup on lecturer screen. |
| **Lecturer Approves** | — | — | — | `present` / `late` | `[FACE_APPROVED]` | Face profile updated. Status confirmed. |
| **Lecturer Rejects** | — | — | — | `absent` | `[FACE_REJECTED]` | Attendance changed to absent. |
| **IP Failed** | Fail | Any | Any | `absent` / `pending` | `[AUTO] IP_NOT_ALLOWED` | Blocked immediately. |

---

### 5.2 Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    actor S as Sinh viên (Mobile PWA)
    participant B as Backend (NestJS + BullMQ)
    participant AI as AI Service (FastAPI)
    participant DB as Postgres + Redis
    actor L as Giảng viên (Desktop Web)

    alt Lần đầu (Chưa có face trong DB)
        S->>B: POST /attendance/check-in (imageBase64, GPS, IP)
        B->>B: Kiểm tra IP (Bắt buộc)
        B->>AI: verifyFace(liveness, embedding)
        B->>DB: Lưu encrypted image & vector vào student_profile
        B->>DB: Ghi nhận attendance = PRESENT [FIRST_TIME_AUTO_REGISTER]
        B-->>S: Kết quả: Có mặt (Đã tự động liên kết khuôn mặt)
    else Điểm danh thông thường
        S->>B: POST /attendance/check-in
        B->>B: Kiểm tra IP
        alt IP Pass + Face Match (GPS lệch)
            B-->>S: Kết quả: Có mặt (Kèm cảnh báo nhẹ GPS)
        else Face Mismatch (Lần 1 -> Thử lại -> Lần 2 vẫn trượt)
            B-->>S: Báo trượt (Hiện nút Thử lại + Nút Đăng ký lại)
            S->>B: POST /attendance/check-in (isReRegistration=true)
            B->>AI: verifyFace (Liveness check)
            B->>DB: Ghi nhận attendance = PRESENT [PENDING_FACE_REVIEW]
            B->>DB: Publish Redis SSE: face-reregister-pending
            B-->>S: Tạm tính Có mặt (Chờ giảng viên duyệt)
            DB-->>L: SSE Push ➔ Tự động mở Modal Duyệt (Old vs New Image)
            alt Giảng viên bấm Chấp thuận
                L->>B: POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/approve
                B->>DB: Ghi đè student_profile (vector + encrypted image)
                B->>DB: Cập nhật attendance = PRESENT [FACE_APPROVED]
                B-->>L: Thành công (Chuyển sang SV tiếp theo trong hàng đợi)
            else Giảng viên bấm Từ chối
                L->>B: POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/reject
                B->>DB: Cập nhật attendance = ABSENT [FACE_REJECTED]
                B-->>L: Đã đánh vắng
            end
        end
    end
```

---

### 5.3 Backend Architecture & Data Contracts

#### A. `AttendanceProcessor` Updates
- **Profile Check:** Before running face comparison, query `student_profile` for existing `faceEmbedding`.
- **Auto-Registration Path:**
  - If `faceEmbedding IS NULL`:
    - Strict check: `isIpAllowed`. If false, reject immediately.
    - AI verify: Ensure liveness ≥ 0.70, no mask, no sunglasses.
    - Persist to `student_profile`: Encrypt raw image with AES-256-GCM, transform raw embedding with secret matrix $M$, and update `student_profile` (`face_embedding`, `encrypted_image_path`, `registered_at`, `matrix_version`).
    - Mark attendance `present` (or `late` based on scheduled start time) with note `[AUTO] FIRST_TIME_AUTO_REGISTER`.
- **Re-Registration Submission Path:**
  - If payload has `isReRegistration: true`:
    - Strict check: `isIpAllowed`.
    - AI verify: Liveness check on the newly uploaded image.
    - Save new image snapshot to `attendance_details`.
    - Mark attendance `status: AttendanceStatus.present`, note: `[AUTO] PENDING_FACE_REVIEW`.
    - Publish SSE event `face-reregister-pending` to `smart-attendance:attendance:events`.

#### B. New Lecturer Face Review Endpoints
In `AttendanceController` (guarded by `@Roles('lecturer', 'admin')`):
1. **`GET /attendance/sessions/:sessionId/pending-face-reviews`**
   - Returns array of pending reviews for the session:
     ```ts
     {
       attendanceId: string;
       studentId: string;
       studentName: string;
       mssv: string;
       capturedAt: string;
       note: string;
     }[]
     ```
2. **`POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/approve`**
   - Fetches the check-in photo from `attendance_details` for `attendanceId`.
   - Decrypts check-in image buffer and calls AI service to extract vector embedding.
   - Encrypts image into `storage/biometrics/` and updates `student_profile` (overwriting old biometrics).
   - Updates `attendance`: `status: AttendanceStatus.present`, note: `[AUTO] FACE_APPROVED`.
   - Broadcasts SSE `attendance-update` to update lecturer roster live.
3. **`POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/reject`**
   - Updates `attendance`: `status: AttendanceStatus.absent`, note: `[AUTO] FACE_REJECTED`.
   - Broadcasts SSE `attendance-update` to update lecturer roster live.

---

### 5.4 Frontend Architecture

#### A. Student Mobile PWA
1. **Remove Forced Registration Screen:**
   - In `frontend/src/app/login/page.tsx`: Remove `if (data.hasRegisteredFace === false) window.location.href = "/student/face-register"`. All students land directly on `/student/dashboard`.
   - `/student/face-register` remains accessible via Settings for voluntary pre-registration.
2. **`useCheckin` Hook Adjustments:**
   - Add state: `faceAttempts: number` (initial 0).
   - If face recognition fails (`LOW_SIMILARITY` / `FACE_RECOGNITION_BELOW_THRESHOLD`):
     - Increment `faceAttempts`.
     - When `faceAttempts >= 1`: UI shows secondary button: *"Đăng ký lại khuôn mặt"* below the primary *"Thử lại"* button.
   - User clicking "Đăng ký lại khuôn mặt":
     - Triggers capture and submits payload `{ sessionId, imageBase64, isReRegistration: true, gpsLat, gpsLng }`.
     - On result received with note including `PENDING_FACE_REVIEW`:
       - Show result card: Status **Có mặt (Tạm tính)** with alert: *"Ảnh mới đang được gửi cho giảng viên đối chiếu. Bạn có thể an tâm vào lớp học."*
3. **GPS Precision Guide Modal (`LocationGuideModal.tsx`):**
   - The project already has a complete guide component (`dashboard/_components/LocationGuide.tsx`) with real screenshots and bilingual copy (`/assest/AndroidGuide/`, `/assest/IOSGuide/`).
   - Extract this existing modal into a shared component (`src/components/LocationGuideModal.tsx`) and connect it directly to the check-in page (`checkin/[session_id]`):
     - When tapping "Xem cách bật vị trí chính xác" on a soft warning in `CheckinResult`.
     - When check-in fails because both Face and GPS were inaccurate.

#### B. Lecturer Dashboard
1. **Real-time Review Trigger:**
   - In `AttendanceTable.tsx`: Listen to SSE event `face-reregister-pending`.
   - On event: Fetch or append the student to `pendingReviews` state list.
   - Automatically trigger open `FaceReviewQueueModal`.
2. **`FaceReviewQueueModal.tsx`:**
   - Displays count: `Yêu cầu duyệt khuôn mặt (1 / N)`.
   - Two columns on desktop / responsive stack:
     - **Ảnh hồ sơ gốc:** `<img src="/api/biometrics/image/:studentId" crossOrigin="use-credentials" />`
     - **Ảnh chụp mới:** `<img src="/api/attendance/:attendanceId/image" crossOrigin="use-credentials" />`
   - Actions:
     - Red Button: `[✕ Không khớp (Đánh vắng)]` ➔ calls `/reject`.
     - Green Button: `[✓ Chấp thuận & Cập nhật]` ➔ calls `/approve`.
     - Arrow buttons `[◀]` / `[▶]` to navigate between pending students.
3. **Table Roster Integration:**
   - Students with `PENDING_FACE_REVIEW` display a distinct amber badge in the table: `Chờ duyệt ảnh`.
   - Clicking this badge directly opens the `FaceReviewQueueModal` focused on that student.

---

## 6. What's Left to the Builder

- Exact micro-animations (Framer Motion transitions for modal popups and queue counter).
- Tailwind token styling for the GPS guide modal (using existing theme colors: `amber-500`, `emerald-500`, `surface-card`, `surface-border`).
- Exact toast copy for lecturer approve/reject actions.
