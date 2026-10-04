# Lecturer Schedule Management & Timetable — Implementation Walkthrough

> **Document:** Feature Implementation Walkthrough  
> **Directory:** `ContextRecord/walkthrough.md`  
> **Target Audience:** Engineering Team, Code Reviewers, Capstone Evaluators  
> **Status:** ✅ Completed, Type-checked & Built Cleanly  
> **Date:** September 28, 2026  

---

## 1. Executive Summary

This document provides a complete technical walkthrough of the **Lecturer Schedule Management & Weekly Timetable** feature implemented for the Smart Attendance System.

Prior to this feature, lecturers had no centralized visual calendar to inspect their weekly teaching commitments, nor did they have the ability to handle day-to-day scheduling anomalies — such as shifting a single session to another date, cancelling a specific lecture, or setting up a make-up class.

This implementation introduces:
1. **A dedicated Timetable Dashboard** for lecturers (`/lecturer/timetable`) supporting both a 7-day visual grid view and a list/agenda view.
2. **Atomic Single-Session Mutations**: Rescheduling and cancellation scoped strictly to a single `class_session` without corrupting the parent recurring `section_schedule`.
3. **Make-up Class Support**: Dynamic generation of one-off make-up sessions anchored within the academic semester.
4. **Zero-Trust Geofence Protection**: A sanitized `/rooms/options` endpoint that exposes room names and locations without disclosing GPS coordinates or geofence boundary radii.
5. **Strict IDOR Prevention**: Robust ownership verification across all database lookups and mutations based solely on verified JWT identity (`req.user.sub`).

---

## 2. Architecture & Design Decisions

### 2.1 Distinction: Recurring Schedules vs. Concrete Sessions

The domain data model separates teaching patterns into two levels:

```
[section_schedule] (Template / Recurring Rule)
 ├── dayOfWeek (e.g., 2 = Monday)
 ├── startTime: "07:30", endTime: "11:00"
 ├── startDate: 2026-09-01, endDate: 2026-12-31
 └── roomId: "Room A-201"
       │
       ▼ generated into
[class_session] (Concrete Occurrence)
 ├── sessionId: UUID
 ├── scheduleId: UUID (FK -> section_schedule)
 ├── sessionDate: "2026-09-15"
 └── sessionStatus: "scheduled" | "cancelled" | "completed"
```

#### Key Problem
A lecturer frequently needs to alter *only one date* (e.g. week 3's Monday session moved to Friday due to a holiday), while keeping all subsequent Mondays intact.

#### Decision
- **Never mutate the recurring `section_schedule`** when modifying a single class.
- **Reschedule in-place**: Directly update `class_session.sessionDate` inside an atomic transaction. This preserves `sessionId`, avoids breaking foreign key integrity in attendance records, and prevents orphaned records.

---

### 2.2 Geofence Privacy & Security Boundaries

In the Smart Attendance System, students check in via mobile device with GPS + Face Recognition. PostGIS evaluates whether student GPS coordinates fall inside `ST_DWithin(room.location, student_location, room.radius)`.

- **Security Risk:** If lecturers or students can query room coordinates (`latitude`, `longitude`, `radius`), attackers could spoof coordinates during mobile check-in.
- **Solution:** 
  - Standard `GET /rooms` remains an **admin-only** endpoint (`@Roles('admin')`).
  - Added `GET /rooms/options` accessible to both lecturers and admins (`@Roles('admin', 'lecturer')`), strictly returning `RoomOptionDto` containing only `{ roomId, room, building, floor }`.

```
Lecturer Client  ───► GET /rooms/options ───► Only { roomId, room, building, floor }
                                               (latitude, longitude, radius STRIPPED)
```

---

### 2.3 Strict IDOR (Insecure Direct Object Reference) Protection

Lecturers must only access and modify sections and sessions they teach.

```mermaid
sequenceDiagram
    autonumber
    actor Lecturer as Lecturer Client
    participant Controller as LecturerTimetableController
    participant Service as LecturerTimetableService
    participant DB as PostgreSQL (Prisma)

    Lecturer->>Controller: PATCH /lecturer/timetable/sessions/:id/reschedule
    Note over Controller: Extracts lecturerId from req.user.sub (JWT HttpOnly cookie)
    Controller->>Service: rescheduleSession(sessionId, dto, lecturerId)
    Service->>DB: tx.classSession.findUnique(sessionId, with schedule.section)
    Note over Service: Verify: session.schedule.section.lecturerId === lecturerId
    alt Lecturer ID does not match
        Service-->>Lecturer: 403 Forbidden ("You do not have permission")
    else Session already ongoing or completed
        Service-->>Lecturer: 400 Bad Request ("Cannot reschedule past/ongoing session")
    else New date conflict or out of semester
        Service-->>Lecturer: 409 Conflict / 400 Bad Request
    else Valid & Owned
        Service->>DB: tx.classSession.update(sessionDate = newDate)
        DB-->>Service: Updated Session
        Service-->>Lecturer: 200 OK (TimetableSessionDto)
    end
```

---

## 3. Backend Implementation

### 3.1 File Overview

| Component | Path | Description |
|-----------|------|-------------|
| **Room Option DTO** | [`room-option-response.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/rooms/dto/room-option-response.dto.ts) | Sanitized room DTO containing no GPS coordinates. |
| **Rooms Service** | [`rooms.service.ts`](file:///d:/Smart-Attendance-System/backend/src/rooms/rooms.service.ts) | Added `listActiveRoomsForLecturer()` method. |
| **Rooms Controller** | [`rooms.controller.ts`](file:///d:/Smart-Attendance-System/backend/src/rooms/rooms.controller.ts) | Exposed `GET /rooms/options` for lecturers. |
| **Timetable DTOs** | [`timetable.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/dashboard/dto/timetable.dto.ts) | Query, response, reschedule, cancel, and make-up DTOs with class-validator. |
| **Timetable Service** | [`lecturer-timetable.service.ts`](file:///d:/Smart-Attendance-System/backend/src/dashboard/lecturer-timetable.service.ts) | Business logic for calendar resolution, IDOR checks, atomic transactions. |
| **Timetable Controller** | [`lecturer-timetable.controller.ts`](file:///d:/Smart-Attendance-System/backend/src/dashboard/lecturer-timetable.controller.ts) | REST endpoints mounted under `/lecturer/timetable`. |
| **Dashboard Module** | [`dashboard.module.ts`](file:///d:/Smart-Attendance-System/backend/src/dashboard/dashboard.module.ts) | Registered controller and service providers. |

---

### 3.2 Key Endpoints & API Contracts

All endpoints below require authentication with the `lecturer` role:

#### 1. `GET /rooms/options`
- **Purpose**: Populate room selection dropdowns without exposing geolocation coordinates.
- **Response**: Array of `{ roomId: string, room: string, building?: string, floor?: number }`.

#### 2. `GET /lecturer/timetable/schedules`
- **Query Params**: `?semesterId=<uuid>` (optional; defaults to the active semester).
- **Response**: List of recurring `section_schedule` items with subject codes, room names, enrolled student counts, and schedule timings.

#### 3. `GET /lecturer/timetable/sessions`
- **Query Params**: `?weekStart=YYYY-MM-DD` (defaults to current week's Monday), `?semesterId=<uuid>`.
- **Response**: List of concrete `class_session` objects within that 7-day window.
- **Dynamic Status**: Uses `resolveEffectiveSessionStatus()` to compare current server time with session date, start time, and end time:
  - If current time is past end time and DB is still `scheduled`, resolves to `completed`.
  - If current time is within `[startTime, endTime]`, resolves to `ongoing`.

#### 4. `PATCH /lecturer/timetable/sessions/:id/reschedule`
- **Body**: `{ newDate: "YYYY-MM-DD", newRoomId?: string, newStartTime?: "HH:mm", newEndTime?: "HH:mm", reason?: string }`
- **Rules & Validations**:
  - Session must exist and belong to the calling lecturer.
  - Session status must not be `ongoing`, `completed`, or `cancelled`.
  - `newDate` must fall within the semester start and end dates.
  - No duplicate session for the same schedule on `newDate`.
  - Executed inside a Prisma `$transaction`.

#### 5. `PATCH /lecturer/timetable/sessions/:id/cancel`
- **Body**: `{ reason?: string }`
- **Rules & Validations**:
  - IDOR ownership validation.
  - Cannot cancel if already completed or cancelled.
  - Cannot cancel if student attendance records already exist (`attendance.count > 0` returns `409 Conflict`).
  - Sets `sessionStatus = 'cancelled'`.

#### 6. `POST /lecturer/timetable/sessions/makeup`
- **Body**: `{ sectionId: string, makeUpDate: "YYYY-MM-DD", roomId: string, startTime: "HH:mm", endTime: "HH:mm", reason?: string }`
- **Rules & Validations**:
  - `sectionId` must be taught by the authenticated lecturer.
  - `makeUpDate` must be within the semester boundaries.
  - Automatically anchors to an active `section_schedule` for that section.
  - Prevents double-booking by ensuring no session exists for that section on that date.
  - Inserts new `class_session` with `isOverride = true`.

---

## 4. Frontend Implementation

### 4.1 File Overview

| Component | Path | Description |
|-----------|------|-------------|
| **React Query Hooks** | [`timetable.ts`](file:///d:/Smart-Attendance-System/frontend/src/lib/api/hooks/timetable.ts) | Query hooks (`useLecturerTimetableSchedules`, `useLecturerWeeklySessions`, `useRoomOptions`) and mutation hooks (`useRescheduleSession`, `useCancelSession`, `useCreateMakeUpSession`) with automatic cache invalidation. |
| **Timetable Page** | [`page.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/lecturer/timetable/page.tsx) | Main page container: week navigation, view toggle (weekly grid vs. list), stats banner, and modal management. |
| **Weekly Grid** | [`WeeklyGrid.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/lecturer/timetable/_components/WeeklyGrid.tsx) | 7-day responsive grid (Mon–Sun). Highlights current day in amber and arranges sessions chronologically. |
| **Session Card** | [`SessionCard.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/lecturer/timetable/_components/SessionCard.tsx) | Individual session card with course badge, time, room, status pill, and dropdown action menu. |
| **Timetable Modals** | [`TimetableModals.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/lecturer/timetable/_components/TimetableModals.tsx) | Clean slide-in / modal dialogs for Rescheduling, Session Cancellation, and Make-up class creation. |
| **Sidebar Navigation** | [`LecturerSidebar.tsx`](file:///d:/Smart-Attendance-System/frontend/src/components/layout/lecturer/LecturerSidebar.tsx) | Added **Thời khóa biểu** / **Timetable** route entry with calendar icon. |
| **Translations** | [`vi/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/vi/common.json), [`en/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/en/common.json) | Complete dual-language dictionary coverage for all timetable components and actions. |

---

### 4.2 Visual Layout & Interaction Flow

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│  Thời khóa biểu (Timetable)                             [ + Tạo buổi học bù (Make-up) ]│
│  Quản lý lịch giảng dạy theo tuần                                                      │
├────────────────────────────────────────────────────────────────────────────────────────┤
│  [ < Tuần trước ]  Tuần: 15/09/2026 - 21/09/2026  [ Tuần sau > ]  [ Hôm nay ]          │
│  View: [ ▦ Lịch tuần (Grid) ] [ ≡ Danh sách (Agenda) ]                                  │
├─────────┬─────────┬─────────┬─────────┬─────────┬─────────┬────────────────────────────┤
│ T2 (Mon)│ T3 (Tue)│ T4 (Wed)│ T5 (Thu)│ T6 (Fri)│ T7 (Sat)│ CN (Sun)                   │
├─────────┼─────────┼─────────┼─────────┼─────────┼─────────┼────────────────────────────┤
│ [Card]  │ [Card]  │ [Card]  │  (Trống)│ [Card]  │  (Trống)│  (Trống)                   │
│ IT001   │ CS102   │ IT001   │         │ Make-up │         │                            │
│ 07:30   │ 09:30   │ 13:00   │         │ 08:00   │         │                            │
│ Room 101│ Room 204│ Room 101│         │ Room 302│         │                            │
│ [⋮ Action]                                                                             │
└─────────┴─────────┴─────────┴─────────┴─────────┴─────────┴────────────────────────────┘
```

#### Session Action Dropdown Options:
- **Dời buổi học (Reschedule)**: Prompts modal with date picker to move session.
- **Hủy buổi học (Cancel)**: Asks for confirmation and optional reason.
- **Điểm danh (Take Attendance)**: Direct deep-link to session attendance screen (`/lecturer/attendance?sessionId=...`).

---

## 5. Security Verification & Checklist

| Security Control | Implementation Location | Status |
|------------------|-------------------------|:------:|
| **Authenticated Role Enforcement** | `@Roles('lecturer')` on `LecturerTimetableController` | PASS |
| **Authentication Identity Source** | Derived solely from `req.user.sub` (JWT cookie); no caller identity passed in body/query | PASS |
| **IDOR Check on Reschedule** | Verifies `classSession -> schedule -> section.lecturerId === req.user.sub` | PASS |
| **IDOR Check on Cancel** | Verifies `classSession -> schedule -> section.lecturerId === req.user.sub` | PASS |
| **IDOR Check on Make-up Creation** | Verifies `classSection.lecturerId === req.user.sub` | PASS |
| **Geofence Coordinate Protection** | `GET /rooms/options` omits `latitude`, `longitude`, `radius` | PASS |
| **State Immutability Guard** | Cannot reschedule or cancel past/ongoing sessions | PASS |
| **Attendance Protection** | Cannot cancel session if attendance records exist (`attendance.count > 0`) | PASS |
| **Transactional Atomicity** | Mutations wrapped in `prisma.$transaction()` | PASS |

---

## 6. How to Verify & Test

### 6.1 Backend Verification
Execute TypeScript compilation to confirm type safety across all DTOs and controllers:
```powershell
npx tsc --noEmit --project tsconfig.json
```

### 6.2 Frontend Verification
Execute Next.js production build to verify routing, React Query hooks, and components:
```powershell
npm run build
```

### 6.3 Manual End-to-End Test Plan

1. **Login as Lecturer**:
   - Access web app at `http://localhost:3000`.
   - Log in with lecturer credentials (e.g. seeded lecturer account).
2. **Navigate to Timetable**:
   - Click **Thời khóa biểu** in the left sidebar or open `/lecturer/timetable`.
   - Verify that your weekly sessions render in the 7-column grid.
3. **Reschedule a Session**:
   - Click the three dots `⋮` on an upcoming session card.
   - Select **Dời buổi học**.
   - Choose a target date within the current semester and click **Xác nhận**.
   - Confirm the session card moves to the new day column and toast notification appears.
4. **Create a Make-up Session**:
   - Click **Tạo buổi học bù** button in header.
   - Choose course section, select a make-up date, room, and start/end time.
   - Submit and verify the make-up class appears in the grid with the `Học bù` badge.
5. **Cancel a Session**:
   - Click `⋮` -> **Hủy buổi học** on an unneeded session.
   - Confirm cancellation. Card status updates to `Đã hủy`.
6. **Geofence Check**:
   - Open browser DevTools Network tab.
   - Filter for `/rooms/options`.
   - Inspect JSON response: ensure only `roomId`, `room`, `building`, and `floor` are returned. Ensure `latitude` and `longitude` are absent.

---

## 7. Roadmap & Phase 3 Enhancements

1. **Per-Session Room & Time Override Table**:
   - *Current limitation:* Make-up and rescheduled sessions reuse the parent schedule's time display if no dedicated override schema exists.
   - *Phase 3 solution:* Introduce a `session_override` table (`sessionId`, `roomId`, `startTime`, `endTime`, `reason`) to persist per-instance timing variations without touching schedule defaults.
2. **Real-Time Student Notification**:
   - Integrate with Redis pub/sub channel `smart-attendance:session:events` so that student devices receive push notifications or SSE alerts immediately when their class is rescheduled or cancelled.
3. **Cross-Section Conflict Detection**:
   - Enhance make-up session validation to check if the lecturer has another overlapping lecture across different sections.
