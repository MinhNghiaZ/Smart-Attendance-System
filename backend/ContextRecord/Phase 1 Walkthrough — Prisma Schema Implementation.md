# Phase 1 Walkthrough — Prisma Schema Implementation

## What Was Done

### 1. `prisma/schema.prisma` — Complete Rewrite

**Generator block** (3 key changes from the original):
```prisma
generator client {
  provider     = "prisma-client"   // replaces deprecated prisma-client-js
  output       = "../src/generated/prisma"
  moduleFormat = "cjs"              // required: tsconfig uses nodenext, NestJS is CommonJS
}
```

**Datasource block** — no `url`, no `extensions` (both live in `prisma.config.ts` and migration SQL respectively):
```prisma
datasource db {
  provider = "postgresql"
}
```

**6 Prisma enums** replacing SQL `VARCHAR + CHECK` constraints:
| Enum | Replaces |
|---|---|
| `DayOfWeek` | `section_schedule.day_of_week CHECK` |
| `SessionStatus` | `class_session.session_status CHECK` |
| `AttendanceStatus` | `attendance.status CHECK` |
| `CheckInMethod` | `attendance.check_in_method CHECK` |
| `RecognitionResult` | `attendance_details.recognition_result CHECK` |
| `DisputeStatus` | `attendance_dispute.status CHECK` |

**17 models** — fully translated from `01-schema.sql`:
- All `@@map` / `@map` decorators applied (PascalCase model ↔ snake_case table)
- All PKs use `@default(dbgenerated("uuidv7()"))` — native in PostgreSQL 18
- `student_profile` and `lecturer_profile` have no `@default` on their PK (shared PK/FK pattern)
- All referential actions declared explicitly (`onDelete: Cascade / Restrict / SetNull`)
- All `@db.*` type annotations preserved (`VarChar`, `Uuid`, `Timestamptz`, `Date`, `Time`, `Text`)

**3 Unsupported columns**:
| Column | Table | Nullable | Impact |
|---|---|---|---|
| `face_embedding` | `student_profile` | ✅ Yes | `findMany()` safe; `$queryRaw` needed to read value |
| `location` | `room` | ❌ No | `create()` blocked; must use `$executeRaw` |
| `student_location` | `attendance_details` | ❌ No | `create()` blocked; must use `$executeRaw` |

---

### 2. Migration — `20260721070136_init/migration.sql`

Prisma auto-generated:
- `CREATE TYPE ... AS ENUM` for all 6 enum types
- `CREATE TABLE` for all 17 tables (exact column types, PKs, defaults)
- `CREATE INDEX` for all B-tree indexes
- `CREATE UNIQUE INDEX` for all unique constraints
- `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` for all 24 foreign keys

**Manually added at top** (before CREATE TABLE, required for extension types):
```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;
```

**Manually added at bottom** (Prisma cannot generate these):
```sql
-- HNSW index for pgvector cosine similarity (face recognition)
CREATE INDEX "student_profile_face_embedding_hnsw_idx"
    ON "student_profile" USING hnsw (face_embedding vector_cosine_ops);

-- GiST spatial indexes for geofencing (ST_DWithin)
CREATE INDEX "room_location_gist_idx" ON "room" USING GIST (location);
CREATE INDEX "attendance_details_student_location_gist_idx"
    ON "attendance_details" USING GIST (student_location);

-- CHECK constraints
ALTER TABLE "semester" ADD CONSTRAINT "semester_date_check"
    CHECK (semester_end_date > semester_start_date);
ALTER TABLE "subject" ADD CONSTRAINT "subject_credit_check" CHECK (credit > 0);
ALTER TABLE "room" ADD CONSTRAINT "room_radius_check" CHECK (radius > 0);
ALTER TABLE "section_schedule" ADD CONSTRAINT "section_schedule_time_check"
    CHECK (end_time > start_time);
ALTER TABLE "section_schedule" ADD CONSTRAINT "section_schedule_date_check"
    CHECK (end_date >= start_date);
```

---

### 3. `src/database/prisma.service.ts` — Import Updated

```diff
- import { PrismaClient } from '@prisma/client';
+ import { PrismaClient } from '../generated/prisma/client';
```

`@prisma/client` remains in `package.json` — the generated client imports from it internally.

---

### 4. Verification Results

| Check | Result |
|---|---|
| `prisma validate` | ✅ "The schema at prisma/schema.prisma is valid 🚀" |
| `prisma migrate dev --name init --create-only` | ✅ Migration generated (360 lines) |
| `prisma migrate reset --force` | ✅ Applied cleanly to `smart_attendance_db` |
| `prisma generate` | ✅ "Generated Prisma Client (7.8.0) to ./src/generated/prisma in 224ms" |
| `nest build` | ✅ Zero TypeScript errors |
| `node dist/src/main.js` | ✅ "Database connection established." / "Nest application successfully started" |

---

## Files Changed

| File | Change |
|---|---|
| [schema.prisma](file:///d:/Smart-Attendance-System/backend/prisma/schema.prisma) | Complete rewrite |
| [20260721070136_init/migration.sql](file:///d:/Smart-Attendance-System/backend/prisma/migrations/20260721070136_init/migration.sql) | Generated + manually extended |
| [prisma.service.ts](file:///d:/Smart-Attendance-System/backend/src/database/prisma.service.ts) | Import path updated |
| `src/generated/prisma/` | Generated — do not edit manually |

---

## Service Layer Constraints (Phase 2)

When implementing domain services, these patterns are mandatory:

```typescript
// ✅ SAFE — Unsupported fields are silently omitted
const rooms = await prisma.room.findMany({ ... });

// ❌ FAILS — location is NOT NULL Unsupported
await prisma.room.create({ data: { ... } });

// ✅ CORRECT — use $executeRaw for writes with geography columns
await prisma.$executeRaw`
  INSERT INTO room (room_id, location, radius, room, building)
  VALUES (uuidv7(), ST_SetSRID(ST_Point(${lng}, ${lat}), 4326), ${radius}, ${room}, ${building})
`;

// ✅ CORRECT — use $queryRaw to read vector/geography values
const profiles = await prisma.$queryRaw<...>`
  SELECT student_id, face_embedding::text FROM student_profile WHERE ...
`;
```
