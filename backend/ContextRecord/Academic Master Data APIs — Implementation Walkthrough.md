# Academic Master Data APIs — Implementation Walkthrough

## Summary

Implemented all 4 Academic Master Data modules (Rooms, Networks, Subjects, Semesters) across 5 phases as specified in the migration-safe implementation plan.

---

## Phase 1: Database Migration ✅

Created migration file [`20260813062900_academic_master_data_fields/migration.sql`](file:///d:/Smart-Attendance-System/backend/prisma/migrations/20260813062900_academic_master_data_fields/migration.sql) using `IF NOT EXISTS` clauses for backward-compatibility with existing seeded data.

**Key additions:**
| Table | New Columns | Constraints Added |
|---|---|---|
| `room` | `floor`, `is_active`, `created_at`, `updated_at`, `created_by`, `updated_by` | `radius > 0`, GiST index preserved |
| `allowed_network` | `description`, `is_active`, `created_at`, `updated_at`, `created_by`, `updated_by` | — |
| `subject` | `description`, `is_active`, `created_at`, `updated_at`, `created_by`, `updated_by` | `credit > 0` |
| `semester` | `code`, `created_at`, `updated_at`, `created_by`, `updated_by` | `end_date > start_date` |

Applied with `prisma migrate deploy` — confirmed ✅ and client regenerated.

---

## Phase 2: DTOs & Validation ✅

All DTOs use `class-validator` decorators and follow `PartialType` for PATCH:

- **Room**: [`CreateRoomDto`](file:///d:/Smart-Attendance-System/backend/src/rooms/dto/create-room.dto.ts) validates latitude (`-90..90`), longitude (`-180..180`), radius (`> 0`), and room code format via regex (`^[A-Za-z0-9]+-[A-Za-z0-9]+`).
- **Network**: [`CreateNetworkDto`](file:///d:/Smart-Attendance-System/backend/src/network/dto/create-network.dto.ts) validates CIDR via a custom `IsCidrConstraint` class-validator constraint wrapping `ipaddr.js`.
- **Subject**: [`CreateSubjectDto`](file:///d:/Smart-Attendance-System/backend/src/subjects/dto/create-subject.dto.ts) validates `credit >= 1`.
- **Semester**: [`CreateSemesterDto`](file:///d:/Smart-Attendance-System/backend/src/semesters/dto/create-semester.dto.ts) accepts ISO date strings; service layer enforces `end > start`.

---

## Phase 3: Services ✅

### [`RoomsService`](file:///d:/Smart-Attendance-System/backend/src/rooms/rooms.service.ts)
- All reads/writes touching the `geography(Point,4326)` column use `$queryRaw` / `$executeRaw` with PostGIS functions.
- `ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography` on write, `ST_Y/ST_X` on read.
- `listRooms` uses `Prisma.sql` + `Prisma.raw` for dynamic `ORDER BY`.
- PATCH/DELETE calls `GeofencingService.invalidateRoomCache(roomId)`.

### [`NetworkService`](file:///d:/Smart-Attendance-System/backend/src/network/network.service.ts)
- Extended with `createNetwork`, `listNetworks`, `getNetworkById`, `updateNetwork`, `deleteNetwork`.
- Every write invalidates the Redis CIDR cache via `invalidateCache()`.
- `isIpAllowed()` now filters only `isActive = true` records from DB.

### [`SubjectsService`](file:///d:/Smart-Attendance-System/backend/src/subjects/subjects.service.ts)
- Standard Prisma CRUD with P2002 → 409 ConflictException mapping.
- `deleteSubject` pre-checks `classSection.count` to return clean 409 before DB `Restrict` fires.

### [`SemestersService`](file:///d:/Smart-Attendance-System/backend/src/semesters/semesters.service.ts)
- `updateSemesterStatus` uses `$transaction` to atomically deactivate all other active semesters when `isActive=true`.
- `status` is a **computed field** (no extra DB column): `active | upcoming | closed | inactive`.
- `deleteSemester` pre-checks `classSection.count`.

---

## Phase 4: Controllers & Module Registration ✅

| Module | Controller | Route | Module File |
|---|---|---|---|
| Rooms | [`RoomsController`](file:///d:/Smart-Attendance-System/backend/src/rooms/rooms.controller.ts) | `POST/GET/PATCH/DELETE /rooms` | [`RoomsModule`](file:///d:/Smart-Attendance-System/backend/src/rooms/rooms.module.ts) |
| Networks | [`NetworkController`](file:///d:/Smart-Attendance-System/backend/src/network/network.controller.ts) | `POST/GET/PATCH/DELETE /networks` | [`NetworkModule`](file:///d:/Smart-Attendance-System/backend/src/network/network.module.ts) |
| Subjects | [`SubjectsController`](file:///d:/Smart-Attendance-System/backend/src/subjects/subjects.controller.ts) | `POST/GET/PATCH/DELETE /subjects` | [`SubjectsModule`](file:///d:/Smart-Attendance-System/backend/src/subjects/subjects.module.ts) |
| Semesters | [`SemestersController`](file:///d:/Smart-Attendance-System/backend/src/semesters/semesters.controller.ts) | `POST/GET/PATCH/DELETE/PATCH-status /semesters` | [`SemestersModule`](file:///d:/Smart-Attendance-System/backend/src/semesters/semesters.module.ts) |

All registered in [`AppModule`](file:///d:/Smart-Attendance-System/backend/src/app.module.ts). All endpoints `@Roles('admin')`.

---

## Phase 5: Unit Tests ✅

**32/32 tests pass:**

| Spec File | Tests |
|---|---|
| [`rooms.service.spec.ts`](file:///d:/Smart-Attendance-System/backend/src/rooms/rooms.service.spec.ts) | Create (success + conflict), getRoomById (found/not-found), deleteRoom (409/success/404) |
| [`network.service.crud.spec.ts`](file:///d:/Smart-Attendance-System/backend/src/network/network.service.crud.spec.ts) | createNetwork, getNetworkById, deleteNetwork, isIpAllowed |
| [`subjects.service.spec.ts`](file:///d:/Smart-Attendance-System/backend/src/subjects/subjects.service.spec.ts) | Create (success + credit=0 + P2002), getById, deleteSubject (409/success) |
| [`semesters.service.spec.ts`](file:///d:/Smart-Attendance-System/backend/src/semesters/semesters.service.spec.ts) | Create (success + date violations), atomic single-active switch, delete 409/success, status computation |

---

## Pre-existing Issues Fixed

- **`biometrics.service.ts`**: Missing `ConflictException` import (pre-existing, now fixed).

## Pre-existing Issues (not caused by our changes)

- `attendance.processor.spec.ts`: Mock type errors with Prisma 7 generated client types.
- `test/users.e2e-spec.ts`: SuperTest type mismatch.
