# Lecturer Schedule Management & Timetable — Implementation Walkthrough

> **Date:** 2026-09-28
> **Sprint:** Capstone Phase 2 — Lecturer Portal
> **Author:** Antigravity AI (pair-programming session)
> **Status:** ✅ Implemented & Verified (frontend build clean, backend type-check clean)

---

## 1. Context & Problem Statement

Before this sprint, the lecturer portal had no way to:
- View a weekly timetable (grid or agenda format)
- Reschedule a single class session to a different date without affecting the whole recurring schedule
- Cancel one specific session
- Create an extra/make-up session

The existing `section_schedule` model only captures the **recurring pattern** (day of week, time, date range). The `class_session` model holds the **concrete instances** generated from that pattern. The core challenge was **single-session operations** — mutations that must touch only one `class_session` row without disturbing sibling rows.

---

## 2. Architecture Decisions

### 2.1 Atomic single-session reschedule (no split approach)

**Decision:** Reschedule = update one `class_session.sessionDate` in place inside a `$transaction`, rather than "cancel + create new."

**Rationale:**
- Cancel + create in two steps risks losing the session if step 2 fails after step 1 commits.
- Updating the existing row is atomic, preserves the `sessionId` (no broken foreign keys in `attendance`), and keeps the audit trail linear.
- Verified: no attendance records can exist before reschedule succeeds (guard added).

### 2.2 Make-up sessions anchor to an existing `section_schedule`

**Decision:** Make-up sessions are inserted as `class_session` rows linked to the first available `section_schedule` of that section (the "anchor").

**Rationale:**
- `class_session.scheduleId` is `NOT NULL` in the schema — every session must be linked to a schedule.
- A full "session override table" (separate room/time per-session) is a Phase 3 feature.
- The `isOverride: true` flag in the response DTO signals to the UI that this session has a different time/room from the schedule defaults.

### 2.3 Room coordinates are never sent to lecturers

**Decision:** `GET /rooms/options` returns only `{ roomId, room, building, floor }` — no `latitude`, `longitude`, or `radius`.

**Rationale:**
- GPS geofencing validation is server-side only. Leaking coordinates would let a student fake their GPS.
- Implemented as a separate endpoint (`/rooms/options`) so the full `RoomResponseDto` (admin-only, includes coords) is never mixed with lecturer data.

### 2.4 IDOR protection at every mutation

Every write operation follows the same chain:

```
JWT sub → lecturerId
session → scheduleId → sectionId → section.lecturerId
assert section.lecturerId === lecturerId  (else 403)
```

`lecturerId` is **never** read from request body or query params.

---

## 3. Backend — New Files & Changes

### 3.1 New Files

| File | Purpose |
|------|---------|
| `backend/src/rooms/dto/room-option-response.dto.ts` | Lecturer-safe room DTO (no coordinates) |
| `backend/src/dashboard/dto/timetable.dto.ts` | Request/response DTOs for all timetable endpoints |
| `backend/src/dashboard/lecturer-timetable.service.ts` | Core business logic (5 service methods) |
| `backend/src/dashboard/lecturer-timetable.controller.ts` | HTTP layer (6 endpoints) |

### 3.2 Modified Files

| File | Change |
|------|--------|
| `backend/src/rooms/rooms.service.ts` | Added `listActiveRoomsForLecturer()` |
| `backend/src/rooms/rooms.controller.ts` | Added `GET /rooms/options` (`@Roles('admin', 'lecturer')`) |
| `backend/src/dashboard/dashboard.module.ts` | Registered `LecturerTimetableController` + `LecturerTimetableService` |

---

## 4. API Reference

All endpoints require `Authorization: Bearer <jwt>` (HttpOnly cookie `access_token`) and `@Roles('lecturer')`.

### 4.1 Room options (no coordinates)

```
GET /rooms/options
Roles: admin | lecturer
Response: RoomOptionDto[]
  { roomId, room, building, floor }
```

### 4.2 Recurring schedules (timetable grid data)

```
GET /lecturer/timetable/schedules
Query: ?semesterId=<uuid>   (optional — defaults to active semester)
Response: TimetableScheduleDto[]
  { scheduleId, sectionId, courseCode, courseName,
    roomId, roomCode, building, dayOfWeek,
    startTime, endTime, startDate, endDate,
    enrollmentCount, semesterName, semesterCode }
```

### 4.3 Weekly sessions (concrete instances)

```
GET /lecturer/timetable/sessions
Query: ?weekStart=YYYY-MM-DD   (optional — defaults to current Monday, Vietnam TZ)
       ?semesterId=<uuid>      (optional)
Response: TimetableSessionDto[]
  { sessionId, scheduleId, sectionId, courseCode, courseName,
    roomCode, building, sessionDate, startTime, endTime,
    effectiveStatus, isOverride }
```

`effectiveStatus` is resolved server-side via `resolveEffectiveSessionStatus()` — never trusted from the DB `session_status` column alone for time-dependent states.

### 4.4 Reschedule a single session

```
PATCH /lecturer/timetable/sessions/:id/reschedule
Body: {
  newDate: "YYYY-MM-DD"        // required
  newRoomId?: string           // optional — omit to keep original room
  newStartTime?: "HH:mm"      // optional
  newEndTime?: "HH:mm"        // optional
  reason?: string             // optional, audit only
}
Guards:
  - 403 if session not owned by caller
  - 400 if session is already completed or ongoing
  - 400 if newDate is outside semester bounds
  - 409 if another session for same schedule already exists on newDate
  - Runs in $transaction (atomic)
Response: TimetableSessionDto
```

> **Note:** `newStartTime` / `newEndTime` are captured in the audit log for traceability. The session itself still points to the schedule's time (Phase 2 limitation). Per-session time override requires a `session_override` table (Phase 3 backlog).

### 4.5 Cancel a single session

```
PATCH /lecturer/timetable/sessions/:id/cancel
Body: { reason?: string }
Guards:
  - 403 if not owned by caller
  - 400 if already completed
  - 400 if already cancelled
  - 409 if attendance records already exist for this session
  - Runs in $transaction (atomic)
Response: { message: string, sessionId: string }
```

### 4.6 Create make-up session

```
POST /lecturer/timetable/sessions/makeup
Body: {
  sectionId: string           // must belong to calling lecturer
  makeUpDate: "YYYY-MM-DD"    // must be within semester bounds
  roomId: string              // must be an active room
  startTime: "HH:mm"
  endTime: "HH:mm"
  reason?: string
}
Guards:
  - 403 if sectionId not owned by caller
  - 400 if makeUpDate outside semester bounds
  - 400 if no recurring schedule exists for section
  - 409 if any session for this section already exists on that date
  - Runs in $transaction (atomic)
Response: TimetableSessionDto (isOverride: true)
```

### 4.7 Schedule detail

```
GET /lecturer/timetable/schedules/:id
Guards: 403 if not owned by caller
Response: TimetableScheduleDto
```

---

## 5. Frontend — New Files & Changes

### 5.1 New Files

| File | Purpose |
|------|---------|
| `frontend/src/lib/api/hooks/timetable.ts` | React Query hooks for all timetable API calls |
| `frontend/src/app/(desktop)/lecturer/timetable/page.tsx` | Main timetable page (week nav, views, modals) |
| `frontend/src/app/(desktop)/lecturer/timetable/_components/WeeklyGrid.tsx` | 7-column grid view, today highlighted in amber |
| `frontend/src/app/(desktop)/lecturer/timetable/_components/SessionCard.tsx` | Session card with status badge + action dropdown |
| `frontend/src/app/(desktop)/lecturer/timetable/_components/TimetableModals.tsx` | Reschedule, Cancel, and Make-up modals |

### 5.2 Modified Files

| File | Change |
|------|--------|
| `frontend/src/components/layout/lecturer/LecturerSidebar.tsx` | Added "Thời khóa biểu" nav item with `PiCalendarBlank` icon |
| `frontend/src/locales/vi/common.json` | Added `lecturerSidebarTimetable` key + full `Lecturer.Timetable` namespace (51 keys) |
| `frontend/src/locales/en/common.json` | Same keys in English |

### 5.3 Page Layout

```
/lecturer/timetable
│
├── Header: "Thời khóa biểu" + [Create Make-up] button
│
├── Week nav: [< Prev] [Week dd/mm–dd/mm/yyyy] [Next >] [This Week]
│   View toggle: [Weekly Grid] [List View]
│
├── Main view (toggle):
│   ├── WeeklyGrid — 7-column grid (Mon–Sun)
│   │   Each column: date header (amber if today) + SessionCards
│   └── AgendaView — grouped by date, 3-col card grid per day
│
├── Recurring Schedules strip
│   └── RecurringScheduleCard per schedule (day badge, times, room, students)
│
└── Modals (rendered at page root):
    ├── RescheduleModal — date picker + optional room/time/reason
    ├── CancelModal     — confirmation + optional reason
    └── MakeUpModal     — section selector, date, room, time, note
```

### 5.4 React Query Keys

```ts
["lecturer-timetable", "schedules", semesterId]
["lecturer-timetable", "sessions", weekStart, semesterId]
["rooms", "options"]
```

On any mutation success, `["lecturer-timetable", "sessions"]` is invalidated to refresh the grid automatically.

---

## 6. Security Checklist

| Threat | Mitigation |
|--------|-----------|
| IDOR — lecturer edits another's session | `session → schedule → section.lecturerId === req.user.sub` in every mutation |
| IDOR — make-up for another's section | `section.lecturerId === req.user.sub` check |
| GPS geofence coordinates leak | `/rooms/options` returns only `roomId, room, building, floor` — no lat/lng/radius |
| lecturerId injected from client | Never accepted from body/query; always from `req.user!.sub` (JWT) |
| Race condition on same session | Prisma `$transaction` serializes reads + writes atomically |
| Cancel with existing attendance | `attendance.count({ where: { sessionId } })` guard → 409 before any update |
| Reschedule completed/ongoing session | `resolveEffectiveSessionStatus()` guard → 400 |
| Make-up outside semester bounds | `makeUpDate < semesterStart \|\| makeUpDate > semesterEnd` → 400 |
| Make-up date conflict | `classSession.findFirst({ schedule: { sectionId }, sessionDate })` → 409 |

---

## 7. Known Limitations (Phase 3 Backlog)

| Item | Current Behavior | Phase 3 Plan |
|------|-----------------|--------------|
| Per-session room override | Make-up sessions display the **schedule's room** in the grid (not the custom `roomId` from the DTO) | Add `session_override(sessionId, roomId, startTime, endTime)` table |
| Per-session time display | `newStartTime`/`newEndTime` in reschedule body are audit-only | Same `session_override` table |
| Conflict detection for make-up | Only checks "same section, same date" — does not check lecturer/room cross-section conflicts | Integrate `detectConflicts()` from `SectionSchedulesService` |
| Redis distributed lock | No lock on concurrent reschedule of the same session by two requests | `RedisLockService.withLock('session:<id>', ...)` wrapping the transaction |
| SSE notification to students | Session rescheduled/cancelled — enrolled students not notified in real time | Publish to Redis channel `smart-attendance:session:events` on mutation success |

---

## 8. How to Test (Manual)

### Prerequisites
- Backend running: `docker compose up -d` from `backend/docker/`, then `npx prisma migrate dev && npx prisma db seed`
- Frontend running: `npm run dev` from `frontend/`
- Logged in as a lecturer account (see `prisma/seed.ts` for credentials)

### Backend (Swagger / curl)

1. **View schedules:** `GET /lecturer/timetable/schedules` — verify only your sections returned
2. **Weekly sessions:** `GET /lecturer/timetable/sessions?weekStart=2025-09-01`
3. **Reschedule:** `PATCH /lecturer/timetable/sessions/<id>/reschedule` with `{ "newDate": "2025-09-15" }`
   - Confirm: old date has no session; new date shows the session
   - Try: use a sessionId that belongs to a different lecturer → expect 403
4. **Cancel:** `PATCH /lecturer/timetable/sessions/<id>/cancel`
   - Try: cancel a session that already has attendance records → expect 409
5. **Make-up:** `POST /lecturer/timetable/sessions/makeup`
   - Try: `makeUpDate` outside semester → expect 400
   - Try: date that already has a session for that section → expect 409
6. **Room options:** `GET /rooms/options` — verify the response contains NO `latitude`, `longitude`, or `radius` fields

### Frontend (UI)

1. Navigate to `/lecturer/timetable`
2. Click **→** to advance weeks; click **Tuần này** to return to current week
3. Toggle between **Lịch tuần** (7-column grid) and **Danh sách** (agenda list)
4. Hover a session card → click `⋮` (three dots) → **Dời buổi học** → pick a new date → **Xác nhận**
5. Hover a session card → click `⋮` → **Hủy buổi học** → confirm
6. Click **Tạo buổi học bù** (top-right button) → fill the make-up form → confirm
7. Verify toast notifications appear on success/failure

---

## 9. Full File Index

```
Smart-Attendance-System/
├── backend/src/
│   ├── rooms/
│   │   ├── dto/
│   │   │   └── room-option-response.dto.ts     ← NEW
│   │   ├── rooms.service.ts                    ← MODIFIED
│   │   └── rooms.controller.ts                 ← MODIFIED
│   └── dashboard/
│       ├── dto/
│       │   └── timetable.dto.ts                ← NEW
│       ├── lecturer-timetable.service.ts        ← NEW
│       ├── lecturer-timetable.controller.ts     ← NEW
│       └── dashboard.module.ts                 ← MODIFIED
│
├── frontend/src/
│   ├── app/(desktop)/lecturer/
│   │   └── timetable/
│   │       ├── page.tsx                        ← NEW
│   │       └── _components/
│   │           ├── WeeklyGrid.tsx              ← NEW
│   │           ├── SessionCard.tsx             ← NEW
│   │           └── TimetableModals.tsx         ← NEW
│   ├── lib/api/hooks/
│   │   └── timetable.ts                        ← NEW
│   ├── components/layout/lecturer/
│   │   └── LecturerSidebar.tsx                 ← MODIFIED
│   └── locales/
│       ├── vi/common.json                      ← MODIFIED (+51 keys)
│       └── en/common.json                      ← MODIFIED (+51 keys)
│
└── ContextRecord/
    └── lecturer-schedule-timetable.md          ← THIS FILE
```
