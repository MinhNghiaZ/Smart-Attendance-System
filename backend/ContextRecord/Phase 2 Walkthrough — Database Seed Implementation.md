# Phase 2 Walkthrough — Database Seed Implementation

## What Was Done

### 1. Verification of Prisma 7 Claims (pre-implementation)

Six claims from the original plan were audited against official Prisma 7 documentation. Key corrections applied:

| Claim | Finding | Applied Fix |
|---|---|---|
| seed config in `package.json` | Deprecated in Prisma 7 | Moved to `prisma.config.ts` |
| Auto-seeding on `migrate reset` | Removed in Prisma 7 | Explicit `npx prisma db seed` required |
| `ts-node` as seed runner | Not recommended | Replaced with `tsx` (Prisma 7 official recommendation) |
| Driver adapter in seed `PrismaClient` | Mandatory | `new PrismaPg({ connectionString })` used |
| Static hardcoded bcrypt hash | Poor DX | Runtime `bcrypt.hash()` with `bcrypt` package |
| Role naming convention | No enforcement in schema | Lowercase decided: `admin`, `lecturer`, `student` |

---

### 2. `prisma.config.ts` — Added `migrations.seed`

```diff
  migrations: {
    path: 'prisma/migrations',
+   seed: 'tsx prisma/seed.ts',
  },
```

`tsx` was chosen over `ts-node` because the project uses `"module": "nodenext"` in `tsconfig.json`, which causes `ts-node` to emit ESM — clashing with the CJS-built Prisma client. `tsx` (esbuild-based) handles this transparently without any `tsconfig.seed.json` override.

---

### 3. `prisma/seed.ts` — Complete Seed Script

#### Architecture

```
PrismaClient (with PrismaPg adapter)
  ↓
main()
  ├── bcrypt.hash('SeedPass@2025', 10)
  ├── [1]  Roles          — upsert by roleName (@unique)
  ├── [2]  Users          — upsert by username (@unique)
  ├── [3]  LecturerProfile — upsert by @id
  ├── [4]  StudentProfile  — upsert by @id
  ├── [5]  Semester        — findOrCreate by semesterName
  ├── [6]  Subject         — upsert by code (@unique)
  ├── [7]  Room            — $executeRaw WHERE NOT EXISTS
  ├── [8]  AllowedNetwork  — upsert by ipAddress (@unique)
  ├── [9]  ClassSection    — findOrCreate by (subject, semester, lecturer)
  ├── [10] SectionSchedule — findOrCreate by (section, dayOfWeek)
  ├── [11] Enrollment      — upsert by @@unique [studentId, sectionId]
  ├── [12] ClassSession    — upsert by @@unique [scheduleId, sessionDate]
  ├── [13] Attendance      — upsert by @@unique [enrollmentId, sessionId]
  ├── [14] AttendanceDetail — $executeRaw WHERE NOT EXISTS
  ├── [15] AttendanceDispute — findFirst guard + create
  ├── [16] SystemConfiguration — upsert by configId (@id)
  └── [17] AuditLog        — createMany guarded by count < 6
```

#### Idempotency Per Model

| Model | Strategy | Reason |
|---|---|---|
| Role, User, Subject, AllowedNetwork | `upsert` | Has `@unique` field |
| StudentProfile, LecturerProfile, SystemConfiguration | `upsert` | `@id` is stable (FK = PK) |
| Enrollment, ClassSession, Attendance | `upsert` | Has `@@unique` compound constraint |
| Semester, ClassSection, SectionSchedule | `findOrCreate` | No natural unique key |
| Room | `$executeRaw WHERE NOT EXISTS` | `NOT NULL geography` blocks `create()` |
| AttendanceDetail | `$executeRaw WHERE NOT EXISTS` | `NOT NULL geography` blocks `create()` |
| AttendanceDispute | `findFirst` guard | No unique constraint |
| AuditLog | `count < 6` guard | Append-only; no natural duplicate check |

#### `$executeRaw` Patterns

```sql
-- Room (geography NOT NULL)
INSERT INTO room (room_id, location, radius, room, building)
SELECT uuidv7(),
       ST_SetSRID(ST_Point($lng, $lat), 4326)::geography,
       $radius, $room, $building
WHERE NOT EXISTS (SELECT 1 FROM room WHERE room = $room AND building = $building)

-- AttendanceDetail (geography NOT NULL)
INSERT INTO attendance_details (detail_id, attendance_id, ..., student_location, ...)
SELECT uuidv7(), $attendanceId::uuid, ...,
       ST_SetSRID(ST_Point($lng, $lat), 4326)::geography, ...
WHERE NOT EXISTS (SELECT 1 FROM attendance_details WHERE attendance_id = $attendanceId::uuid)
```

Both use `uuidv7()` (native PostgreSQL 18) for PK generation, consistent with all other tables.

---

### 4. New Dev Dependencies

```
tsx            — TypeScript runner (esbuild-based); Prisma 7 recommended for seeds
bcrypt         — Runtime password hashing
@types/bcrypt  — TypeScript type definitions
```

---

## Seeded Data Inventory

| Entity | Count | Details |
|---|---|---|
| Roles | 3 | `admin` · `lecturer` · `student` (all lowercase) |
| Users | 12 | 1 admin · 3 lecturers · 8 students |
| LecturerProfiles | 3 | Dept. of CS (×2) · Dept. of Mathematics |
| StudentProfiles | 8 | `face_embedding = NULL` — AI pipeline populates later |
| Semesters | 2 | HK1-2025-2026 (inactive) · HK2-2025-2026 (**active**) |
| Subjects | 6 | CS101, CS201, CS301, CS401, CS501, MATH101 |
| Rooms | 4 | HCMUT campus GPS coords; PostGIS geography |
| AllowedNetworks | 2 | `172.16.0.0/12` · `10.10.0.0/16` |
| ClassSections | 6 | One per subject, all in HK2 |
| SectionSchedules | 6 | Mon–Fri, 07:30–15:00 ICT |
| Enrollments | 24 | Students 1–4 in CS101/201/301; 5–8 in CS401/501/MATH101 |
| ClassSessions | 12 | 2 completed sessions per section |
| Attendances | 48 | Cycle: `present · present · late · absent` |
| AttendanceDetails | 4 | GPS + face recognition for CS101 session 1 |
| AttendanceDisputes | 3 | `pending · approved · rejected` |
| SystemConfigs | 5 | Thresholds, radii, flags |
| AuditLogs | 6 | Login, check-in (success + failure), config change, session start |

### Schedule Reference

| Section | Day | Time (ICT) | Room |
|---|---|---|---|
| CS101 — Introduction to Programming | Monday | 07:30–09:30 | B4-101 |
| CS201 — Data Structures & Algorithms | Tuesday | 09:30–11:30 | B4-201 |
| CS301 — Database Systems | Wednesday | 13:00–15:00 | A3-101 |
| CS401 — Computer Networks | Thursday | 07:30–09:30 | B4-101 |
| CS501 — Software Engineering | Friday | 09:30–11:30 | LAB-CS1 |
| MATH101 — Calculus | Monday | 13:00–15:00 | A3-101 |

---

## Files Changed

| File | Change |
|---|---|
| [prisma.config.ts](file:///d:/Smart-Attendance-System/backend/prisma.config.ts) | Added `migrations.seed: 'tsx prisma/seed.ts'` |
| [prisma/seed.ts](file:///d:/Smart-Attendance-System/backend/prisma/seed.ts) | **[NEW]** Complete seed script (17 tables) |
| `package.json` `devDependencies` | `tsx`, `bcrypt`, `@types/bcrypt` added |

---

## How to Run the Seed

```bash
# Standard (reads seed command from prisma.config.ts)
npx prisma db seed

# Full reset + re-seed workflow (Prisma 7 — seeding is NOT automatic)
npx prisma migrate reset --force
npx prisma db seed

# Run the seed directly (bypasses prisma CLI wrapper)
npx tsx prisma/seed.ts
```

> [!IMPORTANT]
> In Prisma 7, `migrate reset` and `migrate dev` do **not** trigger the seed automatically. Always run `npx prisma db seed` explicitly after a reset.

---

## Verification Results

| Check | Result |
|---|---|
| `npx tsc --noEmit --skipLibCheck` | ✅ Zero TypeScript errors |
| `npx prisma db seed` (first run) | ✅ All 17 tables populated |
| `npx prisma db seed` (second run) | ✅ Identical output — fully idempotent |
| `Room` and `AttendanceDetail` geography | ✅ Inserted via `$executeRaw` |
| Password hashing | ✅ Runtime `bcrypt.hash()` with 10 rounds |

---

## Service Layer Notes (Phase 3+)

When authentication is implemented, compare stored `bcrypt` hashes using `bcrypt.compare()`. The seed uses cost factor `10` (standard for development). Production should use `12`.

If the role guard reads `roleName` from the database, compare against the exact lowercase strings seeded here: `'admin'`, `'lecturer'`, `'student'`.

`face_embedding` is `NULL` for all student profiles. The AI inference pipeline (FastAPI) must call `$executeRaw` with `pgvector` syntax to write embeddings once face enrollment is complete.
