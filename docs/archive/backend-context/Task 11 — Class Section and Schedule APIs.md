# Task 11 — Class Section & Schedule APIs: Walkthrough

## Result

| Check | Status |
|---|---|
| TypeScript build (`npm run build`) | ✅ exit 0 — zero errors |
| New unit tests | ✅ 22/22 passed |
| Pre-existing test suite | Pre-existing failures in `attendance.processor` and `face-recognition` unchanged |

---

## Files Created

### `class-sections/` — 6 files

| File | Purpose |
|---|---|
| [`create-class-section.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/dto/create-class-section.dto.ts) | `subjectId`, `semesterId`, `lecturerId` — all `@IsUUID()` |
| [`update-class-section.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/dto/update-class-section.dto.ts) | All-optional partial; no `@IsUUID` enforcement of lecturer on the DTO level — service rejects it for lecturer role |
| [`class-section-query.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/dto/class-section-query.dto.ts) | Pagination + filters; `lecturerId` param is silently overridden server-side for non-admin roles |
| [`class-section-response.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/dto/class-section-response.dto.ts) | Nested `SubjectSummary`, `SemesterSummary`, `LecturerSummary`; `ClassSectionDetailResponseDto` (extends list response) adds `schedules[]` + `enrollmentCount` |
| [`class-sections.service.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/class-sections.service.ts) | Full CRUD; role-scoped `listSections`; pre-delete enrollment + session guards; lecturer-change re-validation |
| [`class-sections.controller.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/class-sections.controller.ts) | 5 routes + nested `GET :sectionId/schedules` via injected `SectionSchedulesService` |
| [`class-sections.module.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/class-sections.module.ts) | Provides both `ClassSectionsService` and `SectionSchedulesService` |
| [`class-sections.service.spec.ts`](file:///d:/Smart-Attendance-System/backend/src/class-sections/class-sections.service.spec.ts) | 11 unit tests |

### `section-schedules/` — 6 files

| File | Purpose |
|---|---|
| [`create-section-schedule.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/section-schedules/dto/create-section-schedule.dto.ts) | `@Matches` regex for `HH:mm`; `@IsISO8601` for dates; **no `lecturerId` field** |
| [`update-section-schedule.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/section-schedules/dto/update-section-schedule.dto.ts) | All-optional; no `sectionId` — sectionId cannot be changed post-creation |
| [`section-schedule-response.dto.ts`](file:///d:/Smart-Attendance-System/backend/src/section-schedules/dto/section-schedule-response.dto.ts) | Flat response with `roomCode` denormalized from join |
| [`section-schedules.service.ts`](file:///d:/Smart-Attendance-System/backend/src/section-schedules/section-schedules.service.ts) | Full CRUD with `detectConflicts()` engine |
| [`section-schedules.controller.ts`](file:///d:/Smart-Attendance-System/backend/src/section-schedules/section-schedules.controller.ts) | POST / PATCH / DELETE (GET is on the class-sections controller) |
| [`section-schedules.module.ts`](file:///d:/Smart-Attendance-System/backend/src/section-schedules/section-schedules.module.ts) | Provides and exports `SectionSchedulesService` |
| [`section-schedules.service.spec.ts`](file:///d:/Smart-Attendance-System/backend/src/section-schedules/section-schedules.service.spec.ts) | 11 unit tests |

### Modified: [`app.module.ts`](file:///d:/Smart-Attendance-System/backend/src/app.module.ts)

Registered `ClassSectionsModule` and `SectionSchedulesModule` after `SemestersModule`.

---

## Key Design Decisions

### 1. `lecturerId` is never accepted from client input
`CreateSectionScheduleDto` intentionally has no `lecturerId` field. The service resolves it via `sectionId → class_section.lecturerId`. This prevents privilege escalation where a client could substitute a different lecturer's ID to bypass conflict detection.

### 2. Multi-conflict aggregation (not short-circuit)
`detectConflicts()` runs a single `findMany` query with `OR [roomId, lecturerId, sectionId]` and collects all conflict messages simultaneously. The response body on `409` includes a `conflicts: string[]` array. This gives admins a complete picture in one request.

### 3. Adjacent classes are permitted
The overlap query uses strict `startTime: { lt: endTime }` and `endTime: { gt: startTime }` — not `lte/gte`. A class ending at 10:00 does NOT conflict with one starting at 10:00.

### 4. Role-based query scoping in service, not controller
`listSections()` receives `actorRole` and always overrides the `where` clause server-side. The lecturer cannot widen their query by crafting a different `lecturerId` parameter.

### 5. Pre-delete guards before FK cascade
- `deleteSection`: checks `enrollment.count` and `classSession.count` (via schedule chain) before deleting
- `deleteSchedule`: checks `classSession.count` — blocks if sessions have been generated

### 6. Lecturer-change re-validation
When Admin changes `lecturerId` on an existing section with schedules, the service loops through all existing schedule slots and checks them against the new lecturer's timetable before committing.

---

## Endpoints Summary

```
POST   /class-sections                           Admin
GET    /class-sections                           Admin | Lecturer (scoped) | Student (enrolled)
GET    /class-sections/:id                       Admin | Lecturer (own) | Student (enrolled)
PATCH  /class-sections/:id                       Admin | Lecturer (own, no lecturerId change)
DELETE /class-sections/:id                       Admin
GET    /class-sections/:sectionId/schedules      Admin | Lecturer (own) | Student (enrolled)

POST   /section-schedules                        Admin | Lecturer (own section)
PATCH  /section-schedules/:id                    Admin | Lecturer (own section)
DELETE /section-schedules/:id                    Admin | Lecturer (own section)
```
