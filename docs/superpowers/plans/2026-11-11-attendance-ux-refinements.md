> Cập nhật 2026-11-18: Kiểm tra kính râm đã được gỡ khỏi hệ thống. Các mô tả/kết quả về kính râm bên dưới là dữ liệu lịch sử, không còn là yêu cầu hoặc hành vi hiện tại.

# Real-World Deployment UX Refinements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine the smart attendance check-in pipeline for real-world deployment by enabling zero-friction first-time biometric auto-registration, a relaxed IP+Face verification rule, early face re-registration with a live lecturer approval queue, and proactive mobile GPS accuracy guidance.

**Architecture:** The backend (`NestJS + BullMQ`) handles multi-factor rule relaxation, automatic face embedding registration on the first check-in, anti-bypass validated re-registration requests, and atomic biometric updates upon lecturer approval. The frontend (`Next.js PWA + Desktop`) removes the forced registration gate, introduces a 2-attempt face retry threshold before showing re-registration, provides an OS-aware GPS precision modal, and renders a real-time SSE review queue dialog on the lecturer's live attendance dashboard.

**Tech Stack:** NestJS 11, Prisma 7, PostgreSQL 18 (PostGIS + pgvector), BullMQ, Redis Pub/Sub, FastAPI (InsightFace + MiniFASNetV2), Next.js 16 (App Router), Tailwind v4, Framer Motion.

**Spec:** `docs/superpowers/specs/2026-11-11-attendance-ux-refinements-design.md`

## Global Constraints

- Vector embeddings (`vector(512)`) and geography points (`geography(Point,4326)`) are Unsupported types in Prisma 7; all queries touching them must use `$queryRaw` / `$executeRaw`.
- Biometric photos (`storage/biometrics/`) and check-in photos (`storage/attendance/`) must be encrypted using AES-256-GCM. Plaintext image buffers must be zeroized (`buffer.fill(0)`) immediately after encryption/usage.
- Campus network IP verification (`isIpAllowed`) is strictly mandatory for all check-in submissions and auto-registrations.
- Liveness check (MiniFASNetV2 real score ≥ 0.70), mask detection (< 0.70/0.80), and sunglasses detection (< 0.65) must never be bypassed.
- If a lecturer takes no action on a pending face review during class, the attendance record remains `present` with the pending flag; lecturers may review, approve, or reject it at any time in class history.

## Review Focus

1. **Malicious Client Bypassing 1:1 Matching:** A script submits `isReRegistration: true` without an existing face embedding or without any prior failed attempt. *Expected:* Backend returns 400 Bad Request and rejects the bypass.
2. **First-Time Check-In with Liveness Spoof Attempt:** A student without an embedding checks in using a screen photo or fake face. *Expected:* AI service flags liveness failure; no biometric profile is created, and attendance is marked `failed`/`pending` with `LIVENESS_FAILED`.
3. **Missing or Denied GPS Permitted when IP & Face Pass:** A student denies browser location permission or GPS times out, but is connected to campus Wi-Fi and matches their face. *Expected:* Check-in succeeds (`present`/`late`), and a soft warning `[WARNING] GPS_MISSING` is recorded in telemetry.
4. **Race Condition on Concurrent Face Approvals:** Two lecturers or rapid clicks trigger approval on the same `attendanceId`. *Expected:* Atomic check prevents duplicate profile overwrites or corrupted file paths.
5. **Session Disconnection or SSE Drop:** Lecturer's browser temporarily disconnects while a face re-registration is submitted. *Expected:* When reconnecting or reloading, `pending-face-reviews` endpoint fetches all unreviewed requests so none are missed.

---

### Task 1: Backend DTOs, Anti-Bypass Guard, and Submit Check-in DTO

**Files:**
- Modify: `backend/src/attendance/dto/submit-attendance.dto.ts`
- Create: `backend/src/attendance/dto/face-review.dto.ts`
- Modify: `backend/src/attendance/attendance.service.ts`
- Test: `backend/src/attendance/attendance.service.spec.ts`

**Interfaces:**
- Consumes: `SubmitAttendanceDto`, `PrismaService`, `RedisService`
- Produces: `isReRegistration?: boolean` on `SubmitAttendanceDto`, `FaceReviewItemDto`, `FaceReviewActionResponseDto`

- [ ] **Step 1: Write failing unit test for `isReRegistration` validation in `attendance.service.spec.ts`**

```ts
it('should throw BadRequestException when isReRegistration is true but student has no prior failed attempt in session', async () => {
  mockPrisma.studentProfile.findUnique.mockResolvedValue({ studentId: 'student-1', faceEmbedding: 'vector' });
  mockPrisma.attendance.findUnique.mockResolvedValue(null); // No prior attempt
  await expect(service.submitAttendance('student-1', {
    sessionId: 'session-1',
    imageBase64: 'base64data',
    isReRegistration: true,
  }, '10.0.0.1')).rejects.toThrow(BadRequestException);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npm test -- attendance.service.spec.ts`
Expected: FAIL (property `isReRegistration` not defined or validation not implemented)

- [ ] **Step 3: Implement `isReRegistration?: boolean` and Face Review DTOs**

In `backend/src/attendance/dto/submit-attendance.dto.ts`:
Add `@IsOptional() @IsBoolean() isReRegistration?: boolean;`

In `backend/src/attendance/dto/face-review.dto.ts`:
```ts
export class FaceReviewItemDto {
  attendanceId: string;
  studentId: string;
  studentName: string;
  mssv: string;
  capturedAt: string;
  status: string;
  note?: string;
}

export class FaceReviewActionResponseDto {
  success: boolean;
  message: string;
  attendanceId: string;
  newStatus: string;
}
```

In `backend/src/attendance/attendance.service.ts`:
Validate `isReRegistration`: ensure `studentProfile.faceEmbedding` is not null AND existing `attendance` record has failed/pending note before enqueuing BullMQ job.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npm test -- attendance.service.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/attendance/dto/submit-attendance.dto.ts backend/src/attendance/dto/face-review.dto.ts backend/src/attendance/attendance.service.ts backend/src/attendance/attendance.service.spec.ts
git commit -m "feat(attendance): add isReRegistration DTO and anti-bypass server guard"
```

---

### Task 2: Backend `AttendanceProcessor` — Relaxed Multi-Factor Rule & Auto-Registration on First Check-in

**Files:**
- Modify: `backend/src/attendance/attendance.processor.ts`
- Modify: `backend/src/attendance/types/attendance-job.types.ts`
- Test: `backend/src/attendance/attendance.processor.spec.ts`

**Interfaces:**
- Consumes: `AttendanceSubmissionJobData.isReRegistration`, `PrismaService`, `AiServiceClient`, `FaceRecognitionService`, `BiometricStorageService`
- Produces: Auto-registration in `student_profile`, relaxed `present` status with soft GPS warnings

- [ ] **Step 1: Write failing unit tests in `attendance.processor.spec.ts`**

```ts
it('should auto-register face and mark PRESENT when student has no faceEmbedding in DB and IP passes', async () => {
  // Mock studentProfile has no face_embedding
  mockPrisma.$queryRaw.mockResolvedValueOnce([]); // no existing face
  mockNetworkService.isIpAllowed.mockResolvedValue(true);
  mockAiClient.verifyFace.mockResolvedValue({
    isReal: true,
    realScore: 0.95,
    maskScore: 0.1,
    sunglassesScore: 0.1,
    embedding: new Array(512).fill(0.1),
  });
  // Execute job
  const result = await processor.process(mockJob);
  expect(result.status).toBe('present');
  expect(mockFaceRecognition.registerStudentFace).toHaveBeenCalled();
});

it('should mark PRESENT with soft warning when IP and Face pass but GPS is out of range', async () => {
  mockNetworkService.isIpAllowed.mockResolvedValue(true);
  mockGeofencingService.isStudentInRoomRange.mockResolvedValue({ isWithinRange: false, distanceMetres: 250, allowedRadiusMetres: 50, failureReason: 'OUT_OF_RANGE' });
  mockAiClient.verifyFace.mockResolvedValue({ isReal: true, realScore: 0.95, maskScore: 0.1, sunglassesScore: 0.1, embedding: new Array(512).fill(0.1) });
  mockFaceRecognition.verifyStudentFace.mockResolvedValue({ isMatch: true, similarity: 0.85 });
  
  const result = await processor.process(mockJob);
  expect(result.status).toBe('present');
  expect(mockPrisma.attendance.update).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      note: expect.stringContaining('OUT_OF_RANGE'),
    }),
  }));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npm test -- attendance.processor.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement Auto-Registration & Relaxed Multi-Factor in `attendance.processor.ts`**

1. Check if `student_profile` has existing embedding:
   - Query `SELECT face_embedding FROM student_profile WHERE student_id = ${studentId}::uuid AND face_embedding IS NOT NULL`.
   - If empty (first time):
     - Check IP (must pass, else stop).
     - Run AI verify (liveness ≥ 0.70, no mask, no sunglasses).
     - Encrypt & save image to `storage/biometrics/` via `BiometricStorageService`.
     - Call `FaceRecognitionService.registerStudentFace` to persist transformed embedding.
     - Set status `present` (or `late`), note: `[AUTO] FIRST_TIME_AUTO_REGISTER`.
2. Relaxed Multi-Factor Rule:
   - Evaluate IP check (must pass, else reject `IP_NOT_ALLOWED`).
   - Evaluate GPS: If GPS missing or out of range, set `gpsWarning = 'GPS_MISSING'` or `'OUT_OF_RANGE'`, but do NOT return early.
   - Evaluate Face: If face matches (≥ threshold), final status is `present` (or `late`).
   - If `gpsWarning` exists, append `[WARNING] ${gpsWarning}` to attendance note and telemetry detail.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npm test -- attendance.processor.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/attendance/attendance.processor.ts backend/src/attendance/types/attendance-job.types.ts backend/src/attendance/attendance.processor.spec.ts
git commit -m "feat(attendance): implement first-time face auto-registration and relaxed multi-factor rule"
```

---

### Task 3: Backend Face Re-registration Submission & Lecturer Review Endpoints

**Files:**
- Modify: `backend/src/attendance/attendance.processor.ts`
- Modify: `backend/src/attendance/attendance.service.ts`
- Modify: `backend/src/attendance/attendance.controller.ts`
- Modify: `backend/src/attendance/live/attendance-event.relay.ts`
- Test: `backend/src/attendance/attendance.controller.spec.ts`

**Interfaces:**
- Consumes: `POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/approve`, `POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/reject`, `GET /attendance/sessions/:sessionId/pending-face-reviews`
- Produces: SSE event `face-reregister-pending`, profile overwrite on approve, status change to `absent` on reject

- [ ] **Step 1: Write failing unit tests in `attendance.controller.spec.ts`**

```ts
it('should approve face review, overwrite biometrics and broadcast SSE', async () => {
  mockAttendanceService.approveFaceReview.mockResolvedValue({ success: true, message: 'Approved', attendanceId: 'att-1', newStatus: 'present' });
  const result = await controller.approveFaceReview('session-1', 'att-1', mockLecturerReq);
  expect(result.success).toBe(true);
});

it('should reject face review and change status to absent', async () => {
  mockAttendanceService.rejectFaceReview.mockResolvedValue({ success: true, message: 'Rejected', attendanceId: 'att-1', newStatus: 'absent' });
  const result = await controller.rejectFaceReview('session-1', 'att-1', mockLecturerReq);
  expect(result.newStatus).toBe('absent');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npm test -- attendance.controller.spec.ts`
Expected: FAIL (endpoints do not exist)

- [ ] **Step 3: Implement Re-Registration Flow & Review Endpoints**

1. In `attendance.processor.ts`:
   - If `job.data.isReRegistration === true`:
     - Verify IP passes.
     - AI verify liveness on newly uploaded image.
     - Save snapshot to `attendance_details`.
     - Update attendance: `status: AttendanceStatus.present`, `note: '[AUTO] PENDING_FACE_REVIEW'`.
     - Publish Redis event `face-reregister-pending` to `AttendanceEventRelay`.
2. In `attendance.service.ts`:
   - Implement `getPendingFaceReviews(sessionId: string)`: query attendances for session with `note` containing `PENDING_FACE_REVIEW`.
   - Implement `approveFaceReview(sessionId: string, attendanceId: string, lecturerId: string)`:
     - Read check-in photo from `attendance_details`.
     - Extract raw embedding via `AiServiceClient.verifyFace`.
     - Overwrite `student_profile` embedding and encrypted photo via `BiometricsService` / `FaceRecognitionService`.
     - Update attendance `note: '[AUTO] FACE_APPROVED'`.
     - Emit SSE `attendance-update` with status `present`.
   - Implement `rejectFaceReview(sessionId: string, attendanceId: string, lecturerId: string)`:
     - Update attendance: `status: AttendanceStatus.absent`, `note: '[AUTO] FACE_REJECTED'`.
     - Emit SSE `attendance-update` with status `absent`.
3. In `attendance.controller.ts`:
   - Expose endpoints decorated with `@Roles('lecturer', 'admin')`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npm test -- attendance.controller.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/attendance/attendance.processor.ts backend/src/attendance/attendance.service.ts backend/src/attendance/attendance.controller.ts backend/src/attendance/live/attendance-event.relay.ts backend/src/attendance/attendance.controller.spec.ts
git commit -m "feat(attendance): add face review approval and rejection endpoints with SSE dispatch"
```

---

### Task 4: Frontend Student PWA — Seamless Check-in, Retry Counter & Re-registration Flow

**Files:**
- Modify: `frontend/src/app/login/page.tsx`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/page.tsx`

**Interfaces:**
- Consumes: `POST /attendance/check-in` with `{ isReRegistration?: boolean }`
- Produces: 2-attempt retry button + "Đăng ký lại khuôn mặt" trigger, temporary Present result UI

- [ ] **Step 1: Update `login/page.tsx` to remove forced redirection**

Remove `if (data.hasRegisteredFace === false) window.location.href = "/student/face-register";`.
Direct all students straight to `/student/dashboard`.

- [ ] **Step 2: Update `useCheckin` hook in `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`**

1. Add state: `faceAttempts: number` (initial 0), `isReRegistrationMode: boolean` (initial false).
2. On face failure (`LOW_SIMILARITY` / `FACE_RECOGNITION_BELOW_THRESHOLD`):
   - Increment `faceAttempts`.
   - If `faceAttempts >= 1`: provide flag `canRequestReRegistration = true`.
3. Add `handleFaceReRegistration(imageBase64: string)`:
   - Sets `isReRegistrationMode = true`.
   - Calls `POST /attendance/check-in` with `isReRegistration: true`.
4. In GPS acquisition:
   - If GPS acquisition fails or times out, do NOT abort submission when Wi-Fi is online; pass `gpsLat: undefined, gpsLng: undefined` so IP+Face verification can proceed.

- [ ] **Step 3: Update `CheckinResult.tsx` and camera view**

1. If note contains `PENDING_FACE_REVIEW`:
   - Display banner: Status **Có mặt (Tạm tính)**.
   - Message: *"Ảnh mới đang được gửi cho giảng viên đối chiếu. Bạn có thể an tâm vào lớp học."*
2. If note contains `OUT_OF_RANGE` or `GPS_MISSING`:
   - Display non-blocking amber badge: *"⚠️ Vị trí GPS chưa chuẩn xác (IP & Khuôn mặt đã Đạt)"* with link/button *"Xem cách bật vị trí chính xác"*.
3. In camera failure state:
   - Show primary button: *"Thử lại lần nữa"*.
   - If `faceAttempts >= 1`: Show secondary button: *"Đăng ký lại khuôn mặt"*.

- [ ] **Step 4: Verify frontend build succeeds**

Run: `cd frontend && npm run build`
Expected: PASS (no TypeScript or Turbopack bundling errors)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app/login/page.tsx frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx frontend/src/app/(mobile)/student/checkin/[session_id]/page.tsx
git commit -m "feat(student): remove forced registration gate and implement 2-attempt face re-registration flow"
```

---

### Task 5: Frontend Student PWA — Extract & Integrate Existing `LocationGuideModal` into Check-In Flow

**Files:**
- Create/Extract: `frontend/src/components/LocationGuideModal.tsx`
- Modify: `frontend/src/app/(mobile)/student/dashboard/_components/LocationGuide.tsx`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/page.tsx`

**Interfaces:**
- Consumes: Existing `@/lib/constants/location-guide` (`ANDROID_STEPS`, `IOS_STEPS`, images in `/assest/...`), translations `Student.LocationGuide.*`
- Produces: Reusable `LocationGuideModal` with `isOpen: boolean`, `onClose: () => void`. Triggerable from both Dashboard and Check-in Result screen.

- [ ] **Step 1: Extract reusable `LocationGuideModal.tsx`**

Move the modal markup and platform toggle logic from `frontend/src/app/(mobile)/student/dashboard/_components/LocationGuide.tsx` into `frontend/src/components/LocationGuideModal.tsx`.
Props: `{ isOpen: boolean; onClose: () => void; }`.
Keep `LocationGuide.tsx` on the dashboard importing and using this modal.

- [ ] **Step 2: Connect `LocationGuideModal` to Check-in Flow**

1. In `frontend/src/app/(mobile)/student/checkin/[session_id]/page.tsx`:
   - Add state: `const [showGpsGuide, setShowGpsGuide] = useState(false);`
   - Render `<LocationGuideModal isOpen={showGpsGuide} onClose={() => setShowGpsGuide(false)} />`.
2. In `CheckinResult.tsx`:
   - Pass prop `onOpenGpsGuide: () => void`.
   - When result has note `OUT_OF_RANGE` or `GPS_MISSING`: render clickable badge/button *"Xem cách bật vị trí chính xác"* calling `onOpenGpsGuide()`.
3. In camera failure state (when both Face and GPS fail):
   - Add link: *"GPS chưa chính xác? [Xem hướng dẫn cài đặt]"* calling `onOpenGpsGuide()`.

- [ ] **Step 3: Verify frontend build succeeds**

Run: `cd frontend && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/LocationGuideModal.tsx frontend/src/app/(mobile)/student/dashboard/_components/LocationGuide.tsx frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx frontend/src/app/(mobile)/student/checkin/[session_id]/page.tsx
git commit -m "refactor(student): extract LocationGuideModal and integrate into check-in flow"
```

---

### Task 6: Frontend Lecturer Dashboard — Real-time Face Review Queue Modal & Table Integration

**Files:**
- Create: `frontend/src/app/(desktop)/lecturer/classes/[id]/_components/FaceReviewQueueModal.tsx`
- Modify: `frontend/src/app/(desktop)/lecturer/classes/[id]/_components/AttendanceTable.tsx`
- Modify: `frontend/src/app/(desktop)/lecturer/classes/[id]/page.tsx`

**Interfaces:**
- Consumes: SSE `face-reregister-pending`, `GET /attendance/sessions/:sessionId/pending-face-reviews`, `POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/approve`, `POST /attendance/sessions/:sessionId/face-reviews/:attendanceId/reject`
- Produces: Interactive side-by-side comparison popup queue `1/N`, live badge integration

- [ ] **Step 1: Create `FaceReviewQueueModal.tsx`**

1. Props:
   ```ts
   interface Props {
     sessionId: string;
     queue: FaceReviewItemDto[];
     currentIndex: number;
     onClose: () => void;
     onApprove: (attendanceId: string) => Promise<void>;
     onReject: (attendanceId: string) => Promise<void>;
     onNavigate: (index: number) => void;
   }
   ```
2. UI Layout:
   - Header: *"Yêu cầu xét duyệt khuôn mặt mới ({currentIndex + 1} / {queue.length})"*
   - Student details: Name, MSSV, time submitted.
   - Body: Two comparative image frames side-by-side:
     - Left: **Ảnh hồ sơ gốc** (`${apiUrl}/biometrics/image/${item.studentId}`)
     - Right: **Ảnh chụp điểm danh mới** (`${apiUrl}/attendance/${item.attendanceId}/image`)
   - Footer:
     - Button `[✕ Không khớp (Đánh vắng)]` (Rose color, calls `onReject`)
     - Button `[✓ Chấp thuận & Cập nhật]` (Emerald color, calls `onApprove`)
     - Navigation controls if `queue.length > 1`: `[◀ Trước]` and `[Tiếp ▶]`

- [ ] **Step 2: Integrate Review Queue into `AttendanceTable.tsx`**

1. Fetch initial pending reviews on mount: `GET /attendance/sessions/:sessionId/pending-face-reviews`.
2. Listen to SSE event `face-reregister-pending`:
   - Append incoming student to `reviewQueue` state list.
   - Automatically open `FaceReviewQueueModal` if not already open.
3. Roster table badges:
   - If student note contains `PENDING_FACE_REVIEW`:
     - Render amber badge: `Chờ duyệt ảnh`.
     - Clicking the badge opens `FaceReviewQueueModal` focused on that specific student index.
4. Handling actions:
   - On approve/reject: Call respective API, update local query cache, advance queue index or close modal if queue is empty.

- [ ] **Step 3: Verify frontend build succeeds**

Run: `cd frontend && npm run build`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/(desktop)/lecturer/classes/[id]/_components/FaceReviewQueueModal.tsx frontend/src/app/(desktop)/lecturer/classes/[id]/_components/AttendanceTable.tsx frontend/src/app/(desktop)/lecturer/classes/[id]/page.tsx
git commit -m "feat(lecturer): implement real-time face review queue modal with side-by-side comparison"
```

---

### Task 7: Full Stack Integration Verification

**Files:**
- Test: Full backend test suite & frontend production build

- [ ] **Step 1: Run backend test suite**

Run: `cd backend && npm test`
Expected: All unit tests PASS with 0 failures.

- [ ] **Step 2: Run frontend production build & lint**

Run: `cd frontend && npm run build`
Expected: Build passes cleanly with Turbopack.

- [ ] **Step 3: Final commit and summary**

```bash
git commit -m "chore(release): verify all check-in UX improvements, biometrics auto-registration and review queue"
```
