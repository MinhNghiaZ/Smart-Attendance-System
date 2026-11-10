# Lecturer-Configurable Attendance Time Windows — Implementation Walkthrough

> **Document:** Dynamic Attendance Windows (Early Buffer, Grace Period, Max Late) Implementation Walkthrough  
> **Directory:** `ContextRecord/walkthrough.md` (Dedicated Record: `ContextRecord/lecturer-configurable-attendance-windows.md`)  
> **Previous Walkthrough Archive:** [`ContextRecord/two-factor-auth-toggle.md`](file:///d:/Smart-Attendance-System/ContextRecord/two-factor-auth-toggle.md)  
> **Target Audience:** Engineering Team, Instructors, Academic Evaluators / Thesis Committee  
> **Status:** ✅ Completed, Fully Unit-Tested (50/50 suites, 449 tests), Next.js Turbopack Built, Containerized in Docker  
> **Date:** November 10, 2026  

---

## 1. Executive Summary & Objective

### 1.1 Context & Problem Statement
In the initial baseline of the **Smart Attendance System**, check-in time boundaries were hardcoded globally in `backend/src/attendance/constants/attendance-queue.constants.ts`:
- Gate opening time: `CHECKIN_EARLY_BUFFER_MINUTES = 10` (10 minutes before session start).
- On-time threshold: `CHECKIN_GRACE_PERIOD_MINUTES = 15` (up to 15 minutes after start counts as "Present").
- Gate closing threshold: `CHECKIN_MAX_LATE_MINUTES = 30` (16–30 minutes counts as "Late"; after 30 minutes the gate closes and students are marked "Absent").

**Real-world limitations:**
1. **Academic Rigidity**: Different courses have different pedagogical requirements. A 4-hour practical laboratory requires different punctuality rules than a 50-minute lecture.
2. **Classroom Incident Handling**: Instructors had no way to extend the check-in window in real-time when external disruptions occurred (e.g., severe weather, campus traffic delays, classroom projector setup delays).
3. **Student UI Disconnect**: Mobile client interfaces had the 10/15/30m numbers hardcoded into component logic, preventing dynamic synchronization with teacher decisions.

### 1.2 Implemented Solution
This implementation introduces **hierarchical, dynamic attendance time windows** configurable at two distinct levels:
1. **Class Section Default Level**: Configured once per course section via `PATCH /class-sections/:id`. All future sessions automatically inherit these settings.
2. **Live Session Override Level**: Overridden on-the-fly for any scheduled or ongoing class session via `PATCH /attendance/sessions/:sessionId/controls`. Lecturers can extend the check-in window by +15 or +30 minutes in one click while students are standing in class.
3. **Hierarchical 3-Tier Fallback**:
   $$\text{Effective Window} = \text{Session Override} \;\;?\?\;\; \text{Section Default} \;\;?\?\;\; \text{System Default (10m / 15m / 30m)}$$
4. **Strict DB & Domain Invariant Protection**:
   $$0 \le \text{earlyBufferMinutes} \le 60 \quad\text{and}\quad 0 \le \text{gracePeriodMinutes} \le \text{maxLateMinutes} \le 180$$
5. **Real-time UI Synchronization**:
   - **Lecturer Web**: Integrated into `SessionControlsPanel` with a live status badge and a dedicated interactive slider modal `TimeWindowsModal`.
   - **Student Mobile**: `TimeStatusCard` and `useCheckin` read dynamic `session.timeWindows`, adjusting button activation, color transitions (Blue for On-time, Amber for Late), and gate-closed countdowns automatically.

---

## 2. Architecture & Flow Diagram

```mermaid
flowchart TD
    subgraph "Lecturer Configuration"
        A["Lecturer opens Session Detail\n(/lecturer/classes/[id])"] --> B["Clicks Time Windows Button\n(e.g., -10m / +15m / +30m)"]
        B --> C["Opens TimeWindowsModal\n(Adjusts Early / Grace / Max Late sliders)"]
        C --> D["Validation Guard:\n0 <= early <= 60\n0 <= grace <= maxLate <= 180"]
        D -- Invalid --> E["Display Error Banner\nDisable Submit"]
        D -- Valid --> F["PATCH /attendance/sessions/:sessionId/controls"]
        F --> G["PostgreSQL class_session Table Update\n+ AuditLog: SESSION_CONTROLS_UPDATE"]
    end

    subgraph "Dynamic Resolution Engine (time-window.util.ts)"
        H["Check-in Request / Worker Processing"] --> I{"Session Override\nConfigured?"}
        I -- Yes --> J["Use Session Values"]
        I -- No --> K{"Section Default\nConfigured?"}
        K -- Yes --> L["Use Section Values"]
        K -- No --> M["Use System Defaults\n(10m / 15m / 30m)"]
        J --> N["Resolved Effective Time Windows"]
        L --> N
        M --> N
    end

    subgraph "Student Check-In & Evaluation Flow"
        O["Student opens Dashboard"] --> P["GET /attendance/today-sessions\n(Contains dynamic timeWindows)"]
        P --> Q["TimeStatusCard visual state:\n- diff < -earlyBuffer: Scheduled\n- -earlyBuffer <= diff <= grace: Present (Blue)\n- grace < diff <= maxLate: Late (Amber)\n- diff > maxLate: Expired (Gray)"]
        Q --> R["Student submits Face + GPS Check-in"]
        R --> S["AttendanceService Gate:\nReject if diff < -earlyBuffer (SESSION_NOT_STARTED)\nReject if diff > maxLate (CHECKIN_EXPIRED)"]
        S --> T["Enqueue to BullMQ Queue"]
        T --> U["AttendanceProcessor Worker:\nClassify: diff <= grace ? 'present' : (diff <= maxLate ? 'late' : 'absent')"]
    end

    G -.-> I
```

---

## 3. Comprehensive Layer-by-Layer Implementation

### 3.1 Database Layer (PostgreSQL 18 & Prisma 7)
- **Schema Modification** ([`backend/prisma/schema.prisma`](file:///d:/Smart-Attendance-System/backend/prisma/schema.prisma)):
  Added nullable integer columns `earlyBufferMinutes`, `gracePeriodMinutes`, and `maxLateMinutes` to both `ClassSection` and `ClassSession`:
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

- **Migration** ([`backend/prisma/migrations/20261110000000_add_attendance_time_windows/migration.sql`](file:///d:/Smart-Attendance-System/backend/prisma/migrations/20261110000000_add_attendance_time_windows/migration.sql)):
  Added columns along with PostgreSQL CHECK constraints to guarantee data integrity at the database layer:
  ```sql
  -- AlterTable
  ALTER TABLE "class_section" ADD COLUMN "early_buffer_minutes" INTEGER,
  ADD COLUMN "grace_period_minutes" INTEGER,
  ADD COLUMN "max_late_minutes" INTEGER;

  ALTER TABLE "class_session" ADD COLUMN "early_buffer_minutes" INTEGER,
  ADD COLUMN "grace_period_minutes" INTEGER,
  ADD COLUMN "max_late_minutes" INTEGER;

  -- Constraints
  ALTER TABLE "class_section"
    ADD CONSTRAINT "class_section_early_buffer_minutes_check" CHECK (early_buffer_minutes IS NULL OR (early_buffer_minutes >= 0 AND early_buffer_minutes <= 60)),
    ADD CONSTRAINT "class_section_grace_period_minutes_check" CHECK (grace_period_minutes IS NULL OR (grace_period_minutes >= 0 AND grace_period_minutes <= 180)),
    ADD CONSTRAINT "class_section_max_late_minutes_check" CHECK (
      max_late_minutes IS NULL OR (
        max_late_minutes >= 0 AND max_late_minutes <= 180 AND
        (grace_period_minutes IS NULL OR max_late_minutes >= grace_period_minutes)
      )
    );

  ALTER TABLE "class_session"
    ADD CONSTRAINT "class_session_early_buffer_minutes_check" CHECK (early_buffer_minutes IS NULL OR (early_buffer_minutes >= 0 AND early_buffer_minutes <= 60)),
    ADD CONSTRAINT "class_session_grace_period_minutes_check" CHECK (grace_period_minutes IS NULL OR (grace_period_minutes >= 0 AND grace_period_minutes <= 180)),
    ADD CONSTRAINT "class_session_max_late_minutes_check" CHECK (
      max_late_minutes IS NULL OR (
        max_late_minutes >= 0 AND max_late_minutes <= 180 AND
        (grace_period_minutes IS NULL OR max_late_minutes >= grace_period_minutes)
      )
    );
  ```

---

### 3.2 Backend Core Services & Resolution Utility (NestJS 11)

- **Dedicated Time Resolution Engine** ([`backend/src/attendance/utils/time-window.util.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/utils/time-window.util.ts)):
  - Implements `resolveAttendanceTimeWindows({ session, section })` with clean 3-level fallback.
  - Implements `validateTimeWindows(windows)` validating bounds ($0 \dots 60$ min for early buffer, $0 \dots 180$ min for grace/late, and $\text{gracePeriod} \le \text{maxLate}$).
  - Fully tested in [`backend/src/attendance/utils/time-window.util.spec.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/utils/time-window.util.spec.ts).

- **Session Controls DTO** ([`backend/src/attendance/dto/update-session-controls.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/dto/update-session-controls.dto.ts)):
  - Extended `UpdateSessionControlsDto` to accept optional `earlyBufferMinutes`, `gracePeriodMinutes`, and `maxLateMinutes` with class-validator decorators.
  - Extended `SessionControlsResponseDto` to return these fields.

- **Check-In Gate & Today Sessions** ([`backend/src/attendance/attendance.service.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/attendance.service.ts)):
  - `checkIn()`: Dynamically calculates `diff = currentMinutes - scheduledStartMinutes`. Blocks check-in if `diff < -windows.earlyBufferMinutes` (`SESSION_NOT_STARTED`) or `diff > windows.maxLateMinutes` (`CHECKIN_EXPIRED`).
  - `getTodaySessions()`: Gathers `earlyBufferMinutes`, `gracePeriodMinutes`, `maxLateMinutes` and attaches resolved `timeWindows` object to every session item in [`TodaySessionDto`](file:///d:/Smart-Attendance-System/backend/src/attendance/types/attendance-job.types.ts).
  - `updateSessionControls()`: Validates incoming changes against existing session/section records, executes transaction update, and logs to `audit_log` with `actionType: 'SESSION_CONTROLS_UPDATE'`.
  - `getSessionAttendance()`: Enriches `SessionInfoDto` with `timeWindows` so lecturer dashboards display active boundaries.

- **Asynchronous Worker Classifier** ([`backend/src/attendance/attendance.processor.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/attendance.processor.ts)):
  - Loads session and section time windows at BullMQ execution time (preventing race conditions if a lecturer extended the window while student jobs were queued).
  - Evaluates `diff <= timeWindows.gracePeriodMinutes` for `AttendanceStatus.present`.
  - Evaluates `diff <= timeWindows.maxLateMinutes` for `AttendanceStatus.late` (`[AUTO] LATE (+Xm)`).
  - Flags `AttendanceStatus.absent` (`[AUTO] LATE_EXCEEDED (+Xm > Ym)`) if max late minutes elapsed.

- **Course Section Default API** ([`backend/src/class-sections/class-sections.service.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/class-sections.service.ts)):
  - Extended [`UpdateClassSectionDto`](file:///d:/Smart-Attendance-System/backend/src/class-sections/dto/update-class-section.dto.ts) with `earlyBufferMinutes`, `gracePeriodMinutes`, `maxLateMinutes`.
  - `updateSection()` persists section-level defaults and returns them in [`ClassSectionResponseDto`](file:///d:/Smart-Attendance-System/backend/src/class-sections/dto/class-section-response.dto.ts).

---

### 3.3 Frontend Web & Mobile Client Layer (Next.js 16)

- **Lecturer Control Panel** ([`frontend/src/app/(desktop)/lecturer/classes/[id]/_components/SessionControlsPanel.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/lecturer/classes/[id]/_components/SessionControlsPanel.tsx)):
  - Added a distinct violet-themed button displaying the current active time windows:  
    `-${earlyBuffer}m / +${gracePeriod}m / +${maxLate}m`.
  - Shows tooltip preview and opens `TimeWindowsModal` on click.

- **Time Windows Configuration Modal** ([`frontend/src/app/(desktop)/lecturer/classes/[id]/_components/TimeWindowsModal.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/lecturer/classes/[id]/_components/TimeWindowsModal.tsx)):
  - Provides three range sliders:
    1. **Mở cổng trước giờ học** (`0 - 60 phút`, bước nhảy 5 phút).
    2. **Tính đúng giờ trong vòng** (`0 - 180 phút`, bước nhảy 5 phút).
    3. **Cho phép đi trễ tối đa** (`0 - 180 phút`, bước nhảy 5 phút).
  - Visual timeline summary preview showing real-time rules:
    `Mở cổng: -Xm → Đúng giờ: 0 ~ +Ym → Đi trễ: +Y ~ +Zm`.
  - Real-time client-side invariant check: displays an alert banner and disables saving if $\text{gracePeriod} > \text{maxLate}$.

- **Student Mobile Dashboard Card** ([`frontend/src/app/(mobile)/student/dashboard/_components/TimeStatusCard.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(mobile)/student/dashboard/_components/TimeStatusCard.tsx)):
  - Consumes `session.timeWindows` from API.
  - Automatically switches check-in button appearance:
    - **Within Grace Period**: Blue gradient with scanner icon.
    - **Late Window**: Amber gradient (`#f59e0b` to `#d97706`) with "Đi trễ" label.
    - **Expired**: Slate-100 disabled container with "Hết giờ" label.

- **Student Pre-Check Guard** ([`frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`](file:///d:/Smart-Attendance-System/frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts)):
  - Updated page-load validation guard to check `diff < -earlyBuffer` and `diff > maxLate` dynamically.

- **Internationalization (i18n)**:
  - Added translation keys to [`frontend/src/locales/vi/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/vi/common.json) and [`frontend/src/locales/en/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/en/common.json):
    `attendanceTimeWindows`, `earlyBufferMinutesLabel`, `gracePeriodMinutesLabel`, `maxLateMinutesLabel`, `timeWindowsSaved`, `timeWindowsDesc`.

---

## 4. Verification & Testing Evidence

### 4.1 Backend Test-Driven Verification (Jest)
All unit tests were written **before** implementation (RED phase) and verified passing (GREEN phase):
- `time-window.util.spec.ts`: **8/8 tests PASS**
- `attendance.service.spec.ts`: **33/33 tests PASS**
- `attendance.processor.spec.ts`: **20/20 tests PASS**
- `class-sections.service.spec.ts`: **31/31 tests PASS**
- **Complete Test Suite Run**: **50 passed out of 50 suites, 449 total tests PASS (0 failures)**.

```bash
PASS src/attendance/utils/time-window.util.spec.ts
PASS src/attendance/attendance.service.spec.ts
PASS src/attendance/attendance.processor.spec.ts
PASS src/class-sections/class-sections.service.spec.ts
...
Test Suites: 50 passed, 50 total
Tests:       449 passed, 449 total
Snapshots:   0 total
Time:        51.266 s
Ran all test suites.
```

### 4.2 Frontend Compilation Verification
Executed Next.js production build with Turbopack and strict TypeScript check:
```bash
> frontend@0.1.0 build
> next build

▲ Next.js 16.2.4 (Turbopack)
✓ Compiled successfully in 8.8s
  Running TypeScript ...
  Finished TypeScript in 9.4s ...
✓ Generating static pages using 11 workers (28/28) in 518ms
```
- **0 TypeScript errors, 0 lint warnings**.

### 4.3 Containerization & Docker Verification
Rebuilt and deployed images into the unified Docker Compose stack:
```bash
docker compose up -d --build backend frontend
```
All 5 containers are running, healthy, and operational:
```
NAMES                 STATUS                     PORTS
attendance-frontend   Up About a minute          0.0.0.0:3000->3000/tcp
attendance-backend    Up About a minute          0.0.0.0:3001->3001/tcp
smart-attendance-ai   Up About a minute          8000/tcp
attendance-redis      Up About a minute (healthy)0.0.0.0:6379->6379/tcp
vector-geo-db         Up About a minute (healthy)0.0.0.0:5432->5432/tcp
```

---

## 5. Manual Testing Runbook

| Step | Action | Expected Result |
|---|---|---|
| **1. View Section Detail** | Log in as lecturer (`ngochm` or `admin`), open class session `/lecturer/classes/[id]`. | Session header displays `SessionControlsPanel` with Security Toggles (Face, GPS, Network) and the new violet **Time Windows button** (default: `-10m / +15m / +30m`). |
| **2. Open Modal** | Click the Time Windows button. | `TimeWindowsModal` opens displaying 3 range sliders with current values and a dynamic timeline rule preview. |
| **3. Test Invalid Range** | Set *Tính đúng giờ* to `40m` and *Cho phép đi trễ tối đa* to `20m`. | Warning banner appears: *"Thời gian tính đúng giờ không được lớn hơn thời gian trễ tối đa"*. The "Lưu cài đặt" button is disabled. |
| **4. Extend Window** | Adjust sliders to: Mở cổng `-15m`, Đúng giờ `+25m`, Trễ tối đa `+50m`. Click **Lưu cài đặt**. | Toast notification displays *"Đã lưu cài đặt khung giờ điểm danh"*. Button label updates immediately to `-15m / +25m / +50m`. |
| **5. Audit Verification** | Inspect PostgreSQL `audit_log` table. | New record with `action_type: 'SESSION_CONTROLS_UPDATE'` containing `previousControls` and `newControls` with exact time windows. |
| **6. Student Dynamic View** | Log in as a student enrolled in the session on mobile (`/student/dashboard`). | At `+20m` from session start time: Check-in button is **Blue (Present)** instead of Amber (Late), reflecting the new 25m grace period. |
| **7. Late Window View** | At `+35m` from session start time: | Check-in button turns **Amber with "Đi trễ" badge** (previously expired at +30m). Check-in succeeds and is classified as `late` with note `[AUTO] LATE (+35m)`. |
| **8. Expired Gate View** | At `+55m` from session start time: | Gate is closed. Button changes to gray disabled state with label "Hết giờ". Submission attempts receive HTTP 400 `CHECKIN_EXPIRED`. |

---

## 6. Commit History

| Commit Hash | Commit Message | Scope |
|---|---|---|
| `99a8573` | `feat(db): add attendance time window columns to class_section and class_session` | Database migration & Prisma typings |
| `f7213d6` | `feat(attendance): add time window resolver utility and update session controls DTO` | TDD utility & DTO validation |
| `a0dccde` | `feat(attendance): enforce dynamic lecturer-configured time windows in gate and processor` | Gate checking & BullMQ worker classification |
| `f5ed589` | `feat(class-sections): allow configuring section-level default attendance time windows` | Section default configuration API |
| `8b9a195` | `feat(frontend): add lecturer attendance time window settings modal and controls` | Lecturer UI modal, controls panel & i18n |
| `253f48f` | `feat(student): bind student check-in gate and time status card to dynamic time windows` | Mobile client dynamic synchronization |
| `fc1dc9c` | `feat(attendance): expose timeWindows in SessionInfoDto and complete Task 7 verification` | Full stack build verification & Swagger DTOs |
| `cf68b8a` | `fix(frontend): resolve missing i18n namespace and button contrast in TimeWindowsModal` | UI bug fix for translation keys and button styling |
