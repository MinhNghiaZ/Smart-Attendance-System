# Lecturer Configurable Attendance Windows Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow lecturers to customize attendance time-window parameters (`earlyBufferMinutes`, `gracePeriodMinutes`, `maxLateMinutes`) at the class section level (default for all sessions) and override them per class session in real-time.

**Architecture:** Add nullable integer columns for the 3 time windows to `class_section` and `class_session` tables. Implement hierarchical fallback resolution in backend services (`session ?? section ?? default`). Expose controls via `UpdateSessionControlsDto` for sessions and class section settings, then bind dynamic windows to lecturer UI (`SessionControlsPanel`) and student mobile UI (`TimeStatusCard`).

**Tech Stack:** NestJS 11, Prisma 7, PostgreSQL (PostGIS), Next.js 16 (App Router), Tailwind CSS v4, React Query (TanStack Query), Jest.

**Spec:** [`ContextRecord/late-attendance-rules.md`](file:///d:/Smart-Attendance-System/ContextRecord/late-attendance-rules.md)

---

## Global Constraints

- Default parameters when unconfigured: `earlyBufferMinutes = 10`, `gracePeriodMinutes = 15`, `maxLateMinutes = 30`.
- Validation rule invariant: `0 <= earlyBufferMinutes <= 60` and `0 <= gracePeriodMinutes <= maxLateMinutes <= 180`.
- Immutability: Modifications to time windows on a session only affect future check-in evaluations; completed attendance records remain untouched.
- Single-Origin & RBAC: Lecturers can only modify sessions and sections they teach (`section.lecturerId === req.user.sub`); Admins have full access.

---

## Review Focus

- **Grace period equals max late minutes (`gracePeriodMinutes === maxLateMinutes`):** All check-ins before deadline are marked `present`, with 0 late window. Must be accepted without division-by-zero or overlap errors.
- **Immediate close (`maxLateMinutes = 0`):** Attendance gate closes exactly at start time. Submissions at `+1m` must be rejected with `CHECKIN_EXPIRED`.
- **Session override vs Section default precedence:** A session with custom windows must ignore section-level changes; a session with `null` fields must dynamically reflect updated section-level changes.
- **Race condition during BullMQ processing:** Window parameters must be read from the session entity at processing time to allow on-the-fly teacher extensions (e.g. extending by +15m while students are waiting).
- **Student UI countdown synchronization:** When lecturer extends window in real-time, student SSE/polling refreshes `timeWindows` and unlocks disabled check-in button without requiring browser refresh.

---

## File Structure

```
backend/
├── prisma/
│   ├── schema.prisma                                      # Add time window fields to ClassSection & ClassSession
│   └── migrations/20261110000000_add_attendance_time_windows/migration.sql
├── src/
│   ├── attendance/
│   │   ├── constants/attendance-queue.constants.ts       # Base system default constants
│   │   ├── dto/update-session-controls.dto.ts            # Add time window fields to DTOs
│   │   ├── types/attendance-job.types.ts                 # Add timeWindows to TodaySessionDto
│   │   ├── utils/time-window.util.ts                     # Dedicated fallback resolver & validator
│   │   ├── utils/time-window.util.spec.ts                # Unit tests for fallback logic
│   │   ├── attendance.service.ts                         # Apply dynamic windows in checkIn gate
│   │   └── attendance.processor.ts                       # Apply dynamic windows in worker status classifier
│   └── class-sections/
│       ├── dto/update-class-section.dto.ts               # Add time window fields to section update DTO
│       └── class-sections.service.ts                     # Handle section-level time window updates
frontend/
├── src/
│   ├── app/(desktop)/lecturer/classes/[id]/_components/
│   │   ├── SessionControlsPanel.tsx                      # Add Time Windows popover/dialog
│   │   └── TimeWindowsModal.tsx                          # Modal to edit early/grace/late minutes
│   ├── app/(mobile)/student/dashboard/_components/
│   │   └── TimeStatusCard.tsx                            # Use dynamic timeWindows from API
│   └── lib/api/hooks/
│       └── attendance.ts                                 # Update types & mutation hooks
```

---

## Tasks

### Task 1: Database Migration for Attendance Time Windows

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: `backend/prisma/migrations/20261110000000_add_attendance_time_windows/migration.sql`

**Interfaces:**
- Produces: `earlyBufferMinutes: Int?`, `gracePeriodMinutes: Int?`, `maxLateMinutes: Int?` on `ClassSection` and `ClassSession`.

- [ ] **Step 1: Update Prisma schema**
  Add columns to `ClassSection` and `ClassSession` models:
  ```prisma
  // In model ClassSection:
  earlyBufferMinutes Int? @map("early_buffer_minutes")
  gracePeriodMinutes Int? @map("grace_period_minutes")
  maxLateMinutes     Int? @map("max_late_minutes")

  // In model ClassSession:
  earlyBufferMinutes Int? @map("early_buffer_minutes")
  gracePeriodMinutes Int? @map("grace_period_minutes")
  maxLateMinutes     Int? @map("max_late_minutes")
  ```

- [ ] **Step 2: Create SQL migration file**
  Add `ALTER TABLE "class_section"` and `ALTER TABLE "class_session"` statements with check constraints `CHECK (early_buffer_minutes >= 0)` and `CHECK (grace_period_minutes >= 0)` and `CHECK (max_late_minutes >= grace_period_minutes)`.

- [ ] **Step 3: Run migration and regenerate Prisma client**
  Run: `cd backend && npx prisma generate`
  Expected: Generated client updated successfully with new fields.

- [ ] **Step 4: Commit**
  ```bash
  git add backend/prisma/schema.prisma backend/prisma/migrations/
  git commit -m "feat(db): add attendance time window columns to class_section and class_session"
  ```

---

### Task 2: Time Window Fallback Resolver & DTO Validation

**Files:**
- Create: `backend/src/attendance/utils/time-window.util.ts`
- Create: `backend/src/attendance/utils/time-window.util.spec.ts`
- Modify: `backend/src/attendance/dto/update-session-controls.dto.ts`

**Interfaces:**
- Produces: `resolveAttendanceTimeWindows(session: PartialSession): ResolvedTimeWindows`
- Produces: `validateTimeWindows(windows: Partial<ResolvedTimeWindows>): void`

- [ ] **Step 1: Write failing unit test for `time-window.util.spec.ts`**
  Test cases:
  1. All nulls -> returns system defaults (10, 15, 30).
  2. Section configured, session null -> returns section values.
  3. Session configured -> overrides section values.
  4. Invalid invariant (`gracePeriodMinutes > maxLateMinutes`) -> throws `BadRequestException`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npm --prefix backend test -- src/attendance/utils/time-window.util.spec.ts`
  Expected: FAIL

- [ ] **Step 3: Implement `time-window.util.ts`**
  Implement `resolveAttendanceTimeWindows` and `validateTimeWindows` using constants from `attendance-queue.constants.ts`.

- [ ] **Step 4: Update `update-session-controls.dto.ts`**
  Add optional properties:
  `earlyBufferMinutes?: number`
  `gracePeriodMinutes?: number`
  `maxLateMinutes?: number`
  with class-validator `@IsOptional()`, `@IsInt()`, `@Min(0)`, `@Max(180)`. Include in `SessionControlsResponseDto`.

- [ ] **Step 5: Run tests to verify they pass**
  Run: `npm --prefix backend test -- src/attendance/utils/time-window.util.spec.ts`
  Expected: PASS

- [ ] **Step 6: Commit**
  ```bash
  git add backend/src/attendance/utils/ backend/src/attendance/dto/update-session-controls.dto.ts
  git commit -m "feat(attendance): add time window resolver utility and update session controls DTO"
  ```

---

### Task 3: Backend Dynamic Window Integration in Gate & Worker

**Files:**
- Modify: `backend/src/attendance/attendance.service.ts`
- Modify: `backend/src/attendance/attendance.processor.ts`
- Modify: `backend/src/attendance/types/attendance-job.types.ts`
- Test: `backend/src/attendance/attendance.service.spec.ts`
- Test: `backend/src/attendance/attendance.processor.spec.ts`

**Interfaces:**
- Consumes: `resolveAttendanceTimeWindows` from `time-window.util.ts`.
- Produces: `timeWindows` object in `TodaySessionDto` and `SessionControlsResponseDto`.

- [ ] **Step 1: Write failing tests in `attendance.service.spec.ts` and `attendance.processor.spec.ts`**
  - Verify check-in gate respects session custom `maxLateMinutes` (e.g. 45m instead of 30m).
  - Verify check-in processor marks status as `present` when check-in is at +20m if lecturer raised `gracePeriodMinutes` to 25m.

- [ ] **Step 2: Run tests to verify they fail**
  Run: `npm --prefix backend test -- src/attendance/attendance.service.spec.ts src/attendance/attendance.processor.spec.ts`
  Expected: FAIL

- [ ] **Step 3: Implement dynamic windows in `AttendanceService`**
  - In `checkIn`: fetch `session.earlyBufferMinutes`, `session.maxLateMinutes`, plus schedule and section defaults. Use `resolveAttendanceTimeWindows`.
  - In `getTodaySessions`: attach `timeWindows: { earlyBufferMinutes, gracePeriodMinutes, maxLateMinutes }` to each session item.
  - In `updateSessionControls`: accept and persist the 3 window fields in Prisma, validate invariants.

- [ ] **Step 4: Implement dynamic windows in `AttendanceProcessor`**
  - In `process`: compute `resolvedWindows = resolveAttendanceTimeWindows(session)` before evaluating `finalStatus`.
  - Compare `diff` against `resolvedWindows.gracePeriodMinutes` and `resolvedWindows.maxLateMinutes`.

- [ ] **Step 5: Run tests to verify they pass**
  Run: `npm --prefix backend test -- src/attendance/attendance.service.spec.ts src/attendance/attendance.processor.spec.ts`
  Expected: PASS

- [ ] **Step 6: Commit**
  ```bash
  git add backend/src/attendance/
  git commit -m "feat(attendance): enforce dynamic lecturer-configured time windows in gate and processor"
  ```

---

### Task 4: Class Section Level Default Windows API

**Files:**
- Modify: `backend/src/class-sections/dto/update-class-section.dto.ts`
- Modify: `backend/src/class-sections/class-sections.service.ts`
- Test: `backend/src/class-sections/class-sections.service.spec.ts`

**Interfaces:**
- Consumes: `validateTimeWindows` from `time-window.util.ts`.
- Produces: Section update endpoint accepting `earlyBufferMinutes`, `gracePeriodMinutes`, `maxLateMinutes`.

- [ ] **Step 1: Write failing test in `class-sections.service.spec.ts`**
  Test lecturer updating section default windows and propagating to response.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npm --prefix backend test -- src/class-sections/class-sections.service.spec.ts`
  Expected: FAIL

- [ ] **Step 3: Update `UpdateClassSectionDto` and `ClassSectionsService`**
  Add optional fields with validation in DTO. Save fields to `prisma.classSection.update`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npm --prefix backend test -- src/class-sections/class-sections.service.spec.ts`
  Expected: PASS

- [ ] **Step 5: Commit**
  ```bash
  git add backend/src/class-sections/
  git commit -m "feat(class-sections): allow configuring section-level default attendance time windows"
  ```

---

### Task 5: Frontend Lecturer UI — Session & Section Time Window Controls

**Files:**
- Create: `frontend/src/app/(desktop)/lecturer/classes/[id]/_components/TimeWindowsModal.tsx`
- Modify: `frontend/src/app/(desktop)/lecturer/classes/[id]/_components/SessionControlsPanel.tsx`
- Modify: `frontend/src/lib/api/hooks/attendance.ts`
- Modify: `frontend/src/locales/vi/common.json` & `frontend/src/locales/en/common.json`

**Interfaces:**
- Consumes: `useUpdateSessionControls` mutation hook with window fields.
- Produces: Popover/Modal allowing lecturer to adjust earlyBuffer (5-30m), gracePeriod (5-60m), maxLate (10-120m).

- [ ] **Step 1: Add time window translations to `vi/common.json` and `en/common.json`**
  Keys: `attendanceTimeWindows`, `earlyBufferMinutesLabel`, `gracePeriodMinutesLabel`, `maxLateMinutesLabel`, `timeWindowsSaved`.

- [ ] **Step 2: Create `TimeWindowsModal.tsx`**
  Modal with 3 number steppers / range sliders:
  - Mở trước giờ học (phút): [ -10 ]
  - Tính đúng giờ trong vòng (phút): [ 15 ]
  - Đi trễ tối đa trước khi đóng cổng (phút): [ 30 ]
  Includes instant validation check `gracePeriod <= maxLate`.

- [ ] **Step 3: Integrate into `SessionControlsPanel.tsx`**
  Add a button with `PiClockCountdown` icon next to Face/GPS/Network buttons:
  - Displays summary tooltip: `Mở: -10m | Đúng giờ: +15m | Trễ: +30m`.
  - Clicking opens `TimeWindowsModal` to update session controls in 1 click.

- [ ] **Step 4: Verify frontend type check**
  Run: `npx tsc --project frontend/tsconfig.json --noEmit`
  Expected: 0 errors.

- [ ] **Step 5: Commit**
  ```bash
  git add frontend/src/app/(desktop)/lecturer/classes/ frontend/src/lib/api/hooks/attendance.ts frontend/src/locales/
  git commit -m "feat(frontend): add lecturer attendance time window settings modal and controls"
  ```

---

### Task 6: Student Mobile UI Dynamic Window Synchronization

**Files:**
- Modify: `frontend/src/app/(mobile)/student/dashboard/_components/TimeStatusCard.tsx`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`
- Modify: `frontend/src/lib/types/api.ts`

**Interfaces:**
- Consumes: `timeWindows` property from `TodaySessionDto`.
- Produces: Dynamically styled button (Scheduled / Open / Late / Expired) matching session settings.

- [ ] **Step 1: Update API type definitions in `frontend/src/lib/types/api.ts`**
  Add `timeWindows?: { earlyBufferMinutes: number; gracePeriodMinutes: number; maxLateMinutes: number }` to student session types.

- [ ] **Step 2: Update `TimeStatusCard.tsx`**
  Replace hardcoded constants:
  ```typescript
  const earlyBuffer = session.timeWindows?.earlyBufferMinutes ?? 10;
  const gracePeriod = session.timeWindows?.gracePeriodMinutes ?? 15;
  const maxLate = session.timeWindows?.maxLateMinutes ?? 30;

  // Use dynamic boundaries:
  // diff < -earlyBuffer -> Scheduled
  // -earlyBuffer <= diff <= gracePeriod -> Present (Blue)
  // gracePeriod < diff <= maxLate -> Late (Amber)
  // diff > maxLate -> Expired (Gray disabled)
  ```

- [ ] **Step 3: Update `useCheckin.ts` guard**
  Ensure client-side pre-check evaluates against dynamic `session.timeWindows`.

- [ ] **Step 4: Verify frontend type check and build**
  Run: `npx tsc --project frontend/tsconfig.json --noEmit`
  Expected: 0 errors.

- [ ] **Step 5: Commit**
  ```bash
  git add frontend/src/app/(mobile)/student/ frontend/src/lib/types/api.ts
  git commit -m "feat(student): bind student check-in gate and time status card to dynamic time windows"
  ```

---

### Task 7: Full Stack Integration Verification & Docker Rebuild

**Files:**
- Test all backend unit tests: `npm --prefix backend test`
- Build frontend: `npm --prefix frontend run build`

- [ ] **Step 1: Run complete backend unit test suite**
  Run: `npm --prefix backend test`
  Expected: 50+ test suites PASS.

- [ ] **Step 2: Run complete frontend production build**
  Run: `npm --prefix frontend run build`
  Expected: Clean Next.js build.

- [ ] **Step 3: Update local Docker containers**
  Run: `docker compose up -d --build backend frontend`
  Expected: Containers healthy.

- [ ] **Step 4: Final commit & push**
  ```bash
  git commit -m "chore: complete lecturer configurable attendance time windows feature"
  ```
