# Attendance Time Windows, Late Status & Gate Enforcement — Implementation Walkthrough

> **Document:** Feature Implementation Walkthrough  
> **Directory:** `ContextRecord/walkthrough.md` (Archive: `ContextRecord/late-attendance-rules.md`)  
> **Target Audience:** Engineering Team, Code Reviewers, Academic Evaluators  
> **Status:** ✅ Completed, Type-checked & Built Cleanly (44/44 Attendance Tests PASS, 32/32 Backend Suites PASS, Next.js Build 25/25 Routes Clean)  
> **Date:** October 04, 2026  

---

## 1. Executive Summary & Problem Statement

### 1.1 Previous Business Defect
Prior to this implementation, the Smart Attendance System lacked academic regulation time-window enforcement:
- **Missing "Late" (Đi trễ) Attendance Logic**: Regardless of whether a student checked in at 07:35 (class beginning) or 10:55 (5 minutes before class dismissal for a 07:30 – 11:00 lecture), as long as the 3 security layers (IP, GPS, Face Recognition) passed, the backend hardcoded `status: AttendanceStatus.present`.
- **Absence of Time-Window Barriers**: The check-in action button on the Student Dashboard remained active until the class `endTime`. Students arriving 2–3 hours late could still register themselves as "Present" with zero academic penalties.
- **Unused Database Configurations**: Although the Prisma schema and PostgreSQL database already declared `AttendanceStatus.late` and `system_configurations` contained `session.max_late_minutes = '15'`, the backend worker processor and SSE relays ignored them entirely.

### 1.2 Implemented Solution Overview
This update introduces comprehensive time-window enforcement spanning the Student Mobile UI, API Service Guards, BullMQ Queue Worker, and Real-time SSE Relays:
1. **Pre-Session Gate Closure (`< -10 minutes`)**: Check-in portal remains locked before class. Dashboard displays *"Opens at HH:MM"*. Backend rejects incoming requests with `SESSION_NOT_STARTED`.
2. **On-Time Check-In (`-10` to `+15 minutes`)**: Records `present`. Renders an Emerald celebratory screen.
3. **Late Check-In (`+16` to `+30 minutes`)**: Records `late`. Dashboard button switches to amber *"Check in (Late)"*. Quinquennial check-in renders an Amber warning screen adhering to university training regulations and persists an automated audit note `[AUTO] LATE (+Xm)`.
4. **Post-Gate Automatic Lock (`> +30 minutes`)**: Dashboard check-in button is disabled with an *"Expired"* label. Any API submission is blocked with `CHECKIN_EXPIRED`, instructing the student to contact their lecturer with valid justification.

---

## 2. Academic Regulations & Time Window Specifications

Assuming a lecture section with a scheduled start time of `startTime` (e.g., `07:30` AM UTC+7 Vietnam local time):

| Time Window | Real-world Time (07:30 Class) | Recorded Status | System Behavior & User Experience |
|---|---|---|---|
| **Before Open Gate** (`diff < -10 min`) | Before `07:20` | **Gate Closed** | Mobile button shows *"Opens at 07:20"*. Backend rejects with `SESSION_NOT_STARTED`. |
| **On-Time Window** (`-10 <= diff <= +15 min`) | `07:20` – `07:45` | **`present`** | Check-in successful; Emerald UI; Lecturer Live Roster increments "Present" count. |
| **Late Window** (`+16 <= diff <= +30 min`) | `07:46` – `08:00` | **`late`** | Mobile button highlights amber *"Check in (Late)"*. Check-in succeeds with Amber UI and persists audit note `[AUTO] LATE (+Xm)`. |
| **Expired Gate** (`diff > +30 min`) | After `08:00` (e.g., `08:15`, `11:00`) | **Gate Expired** | Mobile button disabled with *"Expired"*. Direct API submissions rejected with `CHECKIN_EXPIRED`. |

---

## 3. Architecture & End-to-End Flow

```
┌────────────────────────────────────────────────────────────────────────────────┐
│                           STUDENT MOBILE PWA (Next.js)                         │
│  - TimeStatusCard: Time-aware (Disabled if > +30m, Amber if +16m -> +30m)      │
│  - useCheckin Hook: Page-load guard prevents opening camera when expired       │
│  - CheckinResult UI: Dedicated Amber theme for 'late' with clock badge         │
└───────────────────────────────────────┬────────────────────────────────────────┘
                                        │ POST /attendance/check-in
                                        ▼
┌────────────────────────────────────────────────────────────────────────────────┐
│                       CORE BACKEND SERVICE (NestJS)                            │
│  AttendanceService.enqueueCheckIn:                                             │
│    ├── Guard 1: Session state verification (cancelled / completed)             │
│    ├── Guard 2: Time-Window: evaluates (now_vn - scheduled_startTime)          │
│    │     ├── diff < -10m: BadRequestException('SESSION_NOT_STARTED')          │
│    │     └── diff > +30m: BadRequestException('CHECKIN_EXPIRED')              │
│    ├── Guard 3: Immutability lock (MANUAL locked / ALREADY_CHECKED_IN)         │
│    └── Push Job to BullMQ Queue ('smart-attendance:attendance')                │
└───────────────────────────────────────┬────────────────────────────────────────┘
                                        │ Async Queue Job
                                        ▼
┌────────────────────────────────────────────────────────────────────────────────┐
│                       ASYNC WORKER (BullMQ Processor)                          │
│  AttendanceProcessor:                                                          │
│    ├── Layer 1: Network IP vs Authorized Campus Subnets                        │
│    ├── Layer 2: GPS PostGIS ST_DWithin (room coords hidden from client)        │
│    ├── Layer 3: AI Liveness & Face Embedding Cosine Similarity                 │
│    └── Final Classification:                                                   │
│          ├── diff <= 15m: status = AttendanceStatus.present                   │
│          ├── 15m < diff <= 30m: status = AttendanceStatus.late                │
│          │   note = '[AUTO] LATE (+Xm)'                                        │
│          └── diff > 30m (failsafe): status = AttendanceStatus.absent           │
│              note = '[AUTO] LATE_EXCEEDED (+Xm > 30m)'                         │
└───────────────────────────────────────┬────────────────────────────────────────┘
                                        │ Redis Pub/Sub Event
                                        ▼
┌────────────────────────────────────────────────────────────────────────────────┐
│                     REALTIME RELAY & SSE BROADCAST                             │
│  - AttendanceEventRelay -> smart-attendance:attendance:events                  │
│  - AttendanceRealtimeService:                                                  │
│      ├── GET /attendance/jobs/:jobId/events  ──► Student receives result       │
│      └── GET /attendance/sessions/:id/live   ──► Lecturer Live Roster updates  │
└────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Backend Implementation Details (NestJS & Prisma)

### 4.1 Queue & Time Threshold Constants
Configured in [`backend/src/attendance/constants/attendance-queue.constants.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/constants/attendance-queue.constants.ts):
```ts
export const CHECKIN_EARLY_BUFFER_MINUTES = 10; // Check-in gate opens 10m prior
export const CHECKIN_GRACE_PERIOD_MINUTES = 15; // First 15m counted as on-time (Present)
export const CHECKIN_MAX_LATE_MINUTES = 30;    // Up to 30m counted as Late; gate closes afterward
```

### 4.2 Guard Layer in `enqueueCheckIn`
Implemented in [`backend/src/attendance/attendance.service.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/attendance.service.ts):
- Consolidates `schedule.startTime` retrieval into the primary `classSession` query to eliminate redundant database round-trips.
- Normalizes server timestamp to Vietnam Local Time (UTC+7):
  ```ts
  const startDate = new Date(session.schedule.startTime);
  const scheduledStartMinutes = startDate.getUTCHours() * 60 + startDate.getUTCMinutes();
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
  const diff = currentMinutes - scheduledStartMinutes;
  ```
- Fast-rejects invalid submissions before enqueuing to BullMQ:
  - If `diff < -10`: throws `BadRequestException('SESSION_NOT_STARTED...')`.
  - If `diff > +30`: throws `BadRequestException('CHECKIN_EXPIRED...')`.

### 4.3 Classification Logic in `AttendanceProcessor`
Implemented in [`backend/src/attendance/attendance.processor.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/attendance.processor.ts):
- Once a student passes all 3 validation layers (IP, GPS, Face):
  - `diff <= 15`: Sets `AttendanceStatus.present`.
  - `15 < diff <= 30`: Sets `AttendanceStatus.late` with audit note `[AUTO] LATE (+${diff}m)`.
  - `diff > 30`: Failsafe handler for queued jobs delayed past deadline; sets `AttendanceStatus.absent` with note `[AUTO] LATE_EXCEEDED (+${diff}m > 30m)`.
- Updates the database `attendance` record atomically.

### 4.4 Real-time SSE Relay & Polling Fallback
- [`backend/src/attendance/types/attendance-realtime.types.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/types/attendance-realtime.types.ts): Extends `AttendanceRealtimeStatus` and `CheckinResultStatus` with `'late'`.
- [`backend/src/attendance/live/attendance-event.relay.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/live/attendance-event.relay.ts): Relays `late` status intact to Redis pub/sub.
- [`backend/src/attendance/live/attendance-realtime.service.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/live/attendance-realtime.service.ts): Forwards `late` status to both student SSE streams (`checkin-result`) and lecturer roster channels (`attendance-update`).
- [`backend/src/attendance/attendance.service.ts`](file:///d:/Smart-Attendance-System/backend/src/attendance/attendance.service.ts): `getJobStatus` returns `status: 'late'` for HTTP polling fallback.

### 4.5 Database Seed Configuration Updates
In [`backend/prisma/seed.ts`](file:///d:/Smart-Attendance-System/backend/prisma/seed.ts):
- `session.early_buffer_minutes`: `'10'`
- `session.grace_period_minutes`: `'15'`
- `session.max_late_minutes`: `'30'`

---

## 5. Frontend Implementation Details (Next.js & Student PWA)

### 5.1 Check-In Result UI (`CheckinResult.tsx`)
Implemented in [`frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx):
- **Amber Theme for Late Arrival**:
  - Icon: `PiClock` with gradient `from-amber-400 to-amber-600` and halo ring `bg-amber-100/60`.
  - Header: *"Late Check-in Recorded!"* (`titleLate`).
  - Subtitle: *"Your check-in was successful but recorded as late according to academic regulations."* (`subtitleLate`).
  - Information Card: Border `border-amber-200/80`, background `bg-amber-50/70`, amber detail badges.
  - Hides the "Retry" button when check-in is successful (`present` or `late`).

### 5.2 Dynamic Action Button (`TimeStatusCard.tsx`)
Implemented in [`frontend/src/app/(mobile)/student/dashboard/_components/TimeStatusCard.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(mobile)/student/dashboard/_components/TimeStatusCard.tsx):
- Dynamically computes minute offsets against class start time:
  - When `diff > 30 minutes`: Action button is disabled with gray styling and labeled *"Expired"*.
  - When `16 <= diff <= 30 minutes`: Action button displays amber gradient styling labeled *"Check in (Late)"*.
  - When `diff <= 15 minutes`: Action button displays standard blue gradient styling labeled *"Check in"*.

### 5.3 Page-load & Submission Guards (`useCheckin.ts`)
Implemented in [`frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`](file:///d:/Smart-Attendance-System/frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts):
- On initial page load:
  - If `diff > 30 minutes`: Bypasses camera initialization and directly displays the expired notice screen.
  - If the student is already marked `late`: Immediately displays the Late result screen without prompting for re-verification.
  - Intercepts HTTP 400 responses: Maps `CHECKIN_EXPIRED` and `SESSION_NOT_STARTED` into user-friendly error views.

### 5.4 Bilingual Internationalization (i18n)
All keys added to both Vietnamese ([`vi/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/vi/common.json)) and English ([`en/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/en/common.json)):
- `titleLate`, `subtitleLate`
- `lateCheckin`, `expiredCheckin`
- `failure_CHECKIN_EXPIRED`, `failure_SESSION_NOT_STARTED`

---

## 6. Testing & Verification Matrix

### 6.1 Backend Unit Tests
Executed via Jest targeting core attendance components:
```powershell
npx jest src/attendance/attendance.service.spec.ts src/attendance/attendance.processor.spec.ts --verbose
```

Result: **44/44 tests PASS (100%)**:
- `AttendanceService.enqueueCheckIn`:
  - `should throw BadRequestException (SESSION_NOT_STARTED) when checking in before early buffer (-10m)`: **PASS**
  - `should throw BadRequestException (CHECKIN_EXPIRED) when checking in after max late minutes (+30m)`: **PASS**
  - `should enqueue successfully when checking in within valid window`: **PASS**
  - `should throw ConflictException when student is already marked present or late`: **PASS**
  - `should throw ConflictException when attendance is MANUAL-locked`: **PASS**
  - `should throw BadRequestException when session is cancelled/completed`: **PASS**
- `AttendanceService.getJobStatus`:
  - `should return present status when job succeeds with present`: **PASS**
  - `should return late status when job succeeds with late`: **PASS**
  - `should return absent status when job fails or rejects`: **PASS**
- `AttendanceProcessor.process`:
  - `should mark as present when within grace period (+15m)`: **PASS**
  - `should mark as late when between +16m and +30m`: **PASS**
  - `should mark as absent when diff exceeds max late minutes (+30m)`: **PASS**
  - `should fail Layer 1 if IP is not allowed`: **PASS**
  - `should fail Layer 2 if GPS is out of range`: **PASS**
  - `should fail Layer 3 if Face validation fails`: **PASS**
  - `should fail Layer 3b if face similarity is too low`: **PASS**

### 6.2 Full Backend Suite Regression
Executed across the entire backend monorepo:
```powershell
npm test
```
Result: **32/32 test suites PASS**, **316/316 total tests PASS**.

### 6.3 Frontend Compilation & Production Build
Executed Next.js production build:
```powershell
cd frontend
npx tsc --noEmit
npm run build
```
Result:
- **TypeScript Compiler**: 0 errors.
- **Next.js Turbopack Build**: Clean build in 20.7s with all **25/25 routes** statically/dynamically generated without any type or lint issues.

---

## 7. Security & Compliance Summary

| Control Area | Implementation Mechanism | Compliance Status |
|---|---|:---:|
| **Zero-Trust Time Authority** | Time differences evaluated strictly on server using UTC+7; client timestamps ignored | PASS |
| **Tamper Resistance** | Geofence coordinates and room radius never exposed to mobile clients | PASS |
| **State Immutability** | Manual lecturer overrides (`MANUAL`) cannot be overwritten by automated student check-ins | PASS |
| **Audit Traceability** | Automated late records tagged with minute offsets in attendance audit logs | PASS |
| **Asynchronous Burst Resilience** | Traffic queued via Redis BullMQ with Redis pub/sub realtime fanout | PASS |
