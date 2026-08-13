# Academic Master Data APIs — Migration-Safe Implementation Plan

This document provides the fact-checked, migration-safe, and scope-aligned technical implementation plan for **Academic Master Data APIs** (Rooms, Allowed Networks, Subjects, and Semesters).

---

## 1. Executive Summary & Objective

The **Academic Master Data APIs** provide high-performance, secure, Admin-only CRUD endpoints for configuring core entities in the Smart Attendance System. 

### Primary Objectives:
1. **Room Management (`/rooms`)**: PostGIS geography point geometry (`Point,4326`), geofencing radius, building, floor, room code (reusing existing `room` field), active status, and automated Redis spatial cache invalidation (`GeofencingService.invalidateRoomCache`).
2. **Allowed Network Management (`/networks`)**: IPv4/IPv6 CIDR range configuration, description, active status, subnet validation, and Redis CIDR cache invalidation (`NetworkService.invalidateCache`).
3. **Subject Management (`/subjects`)**: Subject code uniqueness, positive credit constraint (`credit > 0`), active status, and relational deletion safety.
4. **Semester Management (`/semesters`)**: Semester code/name uniqueness, date range checks (`semesterEndDate > semesterStartDate`), single active semester constraint enforcement via `isActive` flag, and deletion guardrails.

---

## 2. Fact-Checked Gap Analysis & Database Review

Based on direct inspection of `schema.prisma`, seed script (`prisma/seed.ts`), and PostgreSQL migrations (`prisma/migrations`):

### Schema & Data Inspection Findings:
1. **Room Entity**:
   - Current schema has `room` (`VarChar(255)`), `building`, `radius`, `location` (`geography(Point,4326)`).
   - Seed data already populates `room` with building-prefixed values like `'B4-101'`, `'B4-201'`, `'A3-101'`, `'LAB-CS1'`.
   - **Migration Safety**: `room` serves as the room identifier/code. Adding a new `NOT NULL` column `code` without a backfill would fail on existing seeded data. We reuse `room` as the room code (enforcing building-prefixed formatting via DTO validation) and add `floor` (`@default(1)`) and `isActive` (`@default(true)`).
2. **Allowed Network Entity**:
   - Current schema has `networkId`, `networkName`, `ipAddress` (`VarChar(255)` unique).
   - Seed data populates `ipAddress` with CIDR strings (`'172.16.0.0/12'`, `'10.10.0.0/16'`).
   - We add `description` (`Text?`) and `isActive` (`Boolean @default(true)`).
3. **Subject Entity**:
   - Current schema has `subjectId`, `name`, `code` (`VarChar(50)` unique), `credit` (`Int`).
   - We add `description` (`Text?`) and `isActive` (`Boolean @default(true)`).
4. **Semester Entity**:
   - Current schema has `semesterId`, `semesterName`, `semesterStartDate`, `semesterEndDate`, `isActive` (`Boolean @default(false)`).
   - **Single State Model**: `isActive` is the single source of truth. Adding a separate `SemesterStatus` enum creates duplicate, unsynchronized state flags. Lifecycle state (Upcoming vs Closed) is inferred from date ranges (`now < startDate` or `now > endDate`).
5. **PostGIS & Indexes**:
   - Initial migration `20260721070136_init` created GiST index `room_location_gist_idx`.
   - Preserving exact index name `"room_location_gist_idx"` prevents duplicate index creation.

---

## 3. Open Questions (Infrastructure & Business Design)

> [!IMPORTANT]
> The following infrastructure and policy questions require confirmation before final deployment:

1. **Allowed Networks: CIDR Subnets vs Static Public IPs**
   - **Current Implementation**: Codebase uses `ipaddr.js` to match client IP against CIDR subnets (e.g. `172.16.0.0/12`).
   - **Decision Needed**: Should the Admin API support both CIDR subnets and individual static IP addresses (e.g., `/32` or exact IP match), and how should reverse-proxy IP headers (`X-Forwarded-For` / `CF-Connecting-IP`) be trusted in production edge environments?
   - **Subnet Overlap Policy**: Should creating a new network that overlaps an existing active network be rejected with `409 Conflict`, or allowed as a sub-range?

2. **Semester Code Backfill Strategy**
   - **Current State**: Existing `semester` table has `semesterName` (`HK1-2025-2026`), but no `code` column.
   - **Decision Needed**: When adding `code` to `Semester`, should `code` be generated automatically from `semesterName` (e.g., `HK1-2025`) during migration, or remain optional?

---

## 4. Migration-Safe Database Schema Changes

### Proposed `schema.prisma` Updates:

```prisma
// 1. Updated Room Model (Migration-Safe: reuses existing `room` field as room code)
model Room {
  roomId    String                               @id @default(dbgenerated("uuidv7()")) @db.Uuid @map("room_id")
  room      String                               @unique @db.VarChar(255) @map("room") // Room code / identifier e.g. "B4-101"
  building  String                               @db.VarChar(255)
  floor     Int                                  @default(1)
  location  Unsupported("geography(Point,4326)")
  radius    Int                                  @default(50)
  isActive  Boolean                              @default(true) @map("is_active")
  createdAt DateTime?                            @default(now()) @db.Timestamptz(6) @map("created_at")
  updatedAt DateTime?                            @default(now()) @updatedAt @db.Timestamptz(6) @map("updated_at")
  createdBy String?                              @db.Uuid @map("created_by")
  updatedBy String?                              @db.Uuid @map("updated_by")

  sectionSchedules SectionSchedule[]

  @@map("room")
}

// 2. Updated AllowedNetwork Model
model AllowedNetwork {
  networkId   String    @id @default(dbgenerated("uuidv7()")) @db.Uuid @map("network_id")
  networkName String    @db.VarChar(255) @map("network_name")
  ipAddress   String    @unique @db.VarChar(255) @map("ip_address") // CIDR notation or IP
  description String?   @db.Text
  isActive    Boolean   @default(true) @map("is_active")
  createdAt   DateTime? @default(now()) @db.Timestamptz(6) @map("created_at")
  updatedAt   DateTime? @default(now()) @updatedAt @db.Timestamptz(6) @map("updated_at")
  createdBy   String?   @db.Uuid @map("created_by")
  updatedBy   String?   @db.Uuid @map("updated_by")

  @@map("allowed_network")
}

// 3. Updated Subject Model
model Subject {
  subjectId   String    @id @default(dbgenerated("uuidv7()")) @db.Uuid @map("subject_id")
  code        String    @unique @db.VarChar(50)
  name        String    @db.VarChar(255)
  credit      Int
  description String?   @db.Text
  isActive    Boolean   @default(true) @map("is_active")
  createdAt   DateTime? @default(now()) @db.Timestamptz(6) @map("created_at")
  updatedAt   DateTime? @default(now()) @updatedAt @db.Timestamptz(6) @map("updated_at")
  createdBy   String?   @db.Uuid @map("created_by")
  updatedBy   String?   @db.Uuid @map("updated_by")

  classSections ClassSection[]

  @@map("subject")
}

// 4. Updated Semester Model (Single authoritative state via isActive)
model Semester {
  semesterId        String    @id @default(dbgenerated("uuidv7()")) @db.Uuid @map("semester_id")
  code              String?   @unique @db.VarChar(50)
  semesterName      String    @db.VarChar(255) @map("semester_name")
  semesterStartDate DateTime  @db.Date @map("semester_start_date")
  semesterEndDate   DateTime  @db.Date @map("semester_end_date")
  isActive          Boolean   @default(false) @map("is_active")
  createdAt         DateTime? @default(now()) @db.Timestamptz(6) @map("created_at")
  updatedAt         DateTime? @default(now()) @updatedAt @db.Timestamptz(6) @map("updated_at")
  createdBy         String?   @db.Uuid @map("created_by")
  updatedBy         String?   @db.Uuid @map("updated_by")

  classSections ClassSection[]

  @@map("semester")
}
```

### Migration SQL Script (`migration.sql`):
```sql
-- Migration SQL additions
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "floor" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "created_by" UUID;
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "updated_by" UUID;

ALTER TABLE "allowed_network" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "allowed_network" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "allowed_network" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "allowed_network" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "allowed_network" ADD COLUMN IF NOT EXISTS "created_by" UUID;
ALTER TABLE "allowed_network" ADD COLUMN IF NOT EXISTS "updated_by" UUID;

ALTER TABLE "subject" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "subject" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "subject" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "subject" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "subject" ADD COLUMN IF NOT EXISTS "created_by" UUID;
ALTER TABLE "subject" ADD COLUMN IF NOT EXISTS "updated_by" UUID;

ALTER TABLE "semester" ADD COLUMN IF NOT EXISTS "code" VARCHAR(50);
ALTER TABLE "semester" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "semester" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "semester" ADD COLUMN IF NOT EXISTS "created_by" UUID;
ALTER TABLE "semester" ADD COLUMN IF NOT EXISTS "updated_by" UUID;

-- Preserve existing GiST index name
CREATE INDEX IF NOT EXISTS "room_location_gist_idx" ON "room" USING GIST (location);

-- Standard SQL check constraints (matching production migration names)
ALTER TABLE "room" DROP CONSTRAINT IF EXISTS "room_radius_check";
ALTER TABLE "room" ADD CONSTRAINT "room_radius_check" CHECK (radius > 0);

ALTER TABLE "subject" DROP CONSTRAINT IF EXISTS "subject_credit_check";
ALTER TABLE "subject" ADD CONSTRAINT "subject_credit_check" CHECK (credit > 0);

ALTER TABLE "semester" DROP CONSTRAINT IF EXISTS "semester_date_check";
ALTER TABLE "semester" ADD CONSTRAINT "semester_date_check" CHECK (semester_end_date > semester_start_date);
```

---

## 5. API & Endpoint Design Specifications

All endpoints require `@Roles('admin')` guard authorization.

### A. Room Management (`/rooms`)

- `POST /rooms`: Create room (Body: `CreateRoomDto` with `room` code, `building`, `floor`, `latitude`, `longitude`, `radius`, `isActive`).
- `GET /rooms`: List rooms paginated (`RoomQueryDto`).
- `GET /rooms/:id`: Get room detail by UUID.
- `PATCH /rooms/:id`: Update room details or coordinates (`UpdateRoomDto`). Triggers `GeofencingService.invalidateRoomCache(id)`.
- `DELETE /rooms/:id`: Delete room. Returns `409 Conflict` if referenced by `section_schedule`. Triggers `GeofencingService.invalidateRoomCache(id)`.

#### Spatial PostGIS Queries:
- **Write**:
  ```sql
  INSERT INTO room (room_id, room, building, floor, radius, is_active, created_by, updated_by, location)
  VALUES (
    uuidv7(), ${dto.room}, ${dto.building}, ${dto.floor}, ${dto.radius}, ${dto.isActive}, ${adminId}::uuid, ${adminId}::uuid,
    ST_SetSRID(ST_MakePoint(${dto.longitude}, ${dto.latitude}), 4326)::geography
  )
  RETURNING room_id, room, building, floor, radius, is_active, created_at, updated_at,
            ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude;
  ```
- **Read**:
  ```sql
  SELECT r.room_id, r.room, r.building, r.floor, r.radius, r.is_active, r.created_at, r.updated_at,
         ST_Y(r.location::geometry) AS latitude,
         ST_X(r.location::geometry) AS longitude
  FROM room r WHERE r.room_id = ${id}::uuid;
  ```

---

### B. Allowed Network Management (`/networks`)

- `POST /networks`: Create network (`CreateNetworkDto`). Triggers `NetworkService.invalidateCache()`.
- `GET /networks`: List networks (`NetworkQueryDto`).
- `PATCH /networks/:id`: Update network (`UpdateNetworkDto`). Triggers `NetworkService.invalidateCache()`.
- `DELETE /networks/:id`: Delete network. Triggers `NetworkService.invalidateCache()`.

---

### C. Subject Management (`/subjects`)

- `POST /subjects`: Create subject (`CreateSubjectDto`).
- `GET /subjects`: List subjects (`SubjectQueryDto`).
- `GET /subjects/:id`: Get subject by ID.
- `PATCH /subjects/:id`: Update subject (`UpdateSubjectDto`).
- `DELETE /subjects/:id`: Delete subject. Returns `409 Conflict` if referenced by `class_section`.

---

### D. Semester Management (`/semesters`)

- `POST /semesters`: Create semester (`CreateSemesterDto`). Enforces `semesterEndDate > semesterStartDate`.
- `GET /semesters`: List semesters (`SemesterQueryDto`).
- `GET /semesters/:id`: Get semester by ID.
- `PATCH /semesters/:id`: Update semester (`UpdateSemesterDto`).
- `PATCH /semesters/:id/status`: Activate or close semester (`UpdateSemesterStatusDto`).
  - **Single Active Semester Atomic Transaction (Fixed Pseudocode)**:
    ```ts
    return this.prisma.$transaction(async (tx) => {
      // 1. If activating this semester, deactivate all other active semesters
      if (dto.isActive) {
        await tx.semester.updateMany({
          where: {
            isActive: true,
            NOT: { semesterId },
          },
          data: {
            isActive: false,
            updatedBy: adminId,
          },
        });
      }

      // 2. Update target semester status
      return tx.semester.update({
        where: { semesterId },
        data: {
          isActive: dto.isActive,
          updatedBy: adminId,
        },
      });
    });
    ```
- `DELETE /semesters/:id`: Delete semester. Returns `409 Conflict` if referenced by `class_section`.

---

## 6. Implementation Phases & Task Breakdown

### Phase 1: Migration-Safe Database Schema & Migration
- **Goal**: Apply migration-safe schema additions to `schema.prisma` and generate Prisma client.
- **Tasks**:
  1. Add optional/defaulted fields to `Room`, `AllowedNetwork`, `Subject`, and `Semester`.
  2. Write migration SQL with `IF NOT EXISTS` columns and check constraints (`radius > 0`, `credit > 0`, `end_date > start_date`).
  3. Execute `npx prisma migrate dev` and verify no existing seed data is corrupted.

### Phase 2: DTOs & Validation Layer
- **Goal**: Create DTO classes with `class-validator` and Swagger decorators.
- **Tasks**:
  1. `Room` DTOs: Validate `latitude` (`-90..90`), `longitude` (`-180..180`), `radius` (`> 0`), and enforce building-prefixed room code formatting (e.g. `B4-101`).
  2. `Network` DTOs: Validate CIDR format via `isValidCidr`.
  3. `Subject` DTOs: Validate `credit` (`> 0`).
  4. `Semester` DTOs: Validate `semesterEndDate > semesterStartDate`.

### Phase 3: Services Implementation & Cache Integration
- **Goal**: Implement business logic services.
- **Tasks**:
  1. `RoomsService`: Spatial raw SQL queries and `GeofencingService.invalidateRoomCache` integration.
  2. `NetworkService`: Add CRUD methods and `invalidateCache` integration.
  3. `SubjectsService`: CRUD logic and `class_section` reference pre-checks.
  4. `SemestersService`: Single active semester `$transaction` switch and `class_section` pre-checks.

### Phase 4: Controllers & Audit Logging
- **Goal**: Expose endpoints protected by `@Roles('admin')` and write audit logs.
- **Tasks**:
  1. Implement `RoomsController`, `NetworkController`, `SubjectsController`, `SemestersController`.
  2. Write `AuditLog` records (`ROOM_CREATE`, `ROOM_UPDATE`, `NETWORK_CREATE`, `SUBJECT_CREATE`, `SEMESTER_ACTIVATE`, etc.).
  3. Register modules in `AppModule`.

### Phase 5: Verification & Comprehensive Testing
- **Goal**: Implement unit and E2E test suites with 80%+ coverage.
- **Tasks**:
  1. Unit tests for spatial query builders, CIDR validation, and single-active-semester transactions.
  2. E2E tests for Admin RBAC (verifying `403 Forbidden` for non-admin tokens) and `409 Conflict` on deleting referenced records.

---

## 7. Deliverables Checklist

- [ ] Migration-safe database migration script compatible with existing seed data.
- [ ] Room Management module (`RoomsService`, `RoomsController`, DTOs, unit & E2E tests).
- [ ] Network Management CRUD extension (`NetworkService`, `NetworkController`, DTOs, unit & E2E tests).
- [ ] Subject Management module (`SubjectsService`, `SubjectsController`, DTOs, unit & E2E tests).
- [ ] Semester Management module (`SemestersService`, `SemestersController`, DTOs, unit & E2E tests).
- [ ] Comprehensive unit and E2E test suites covering RBAC, PostGIS conversions, Redis cache eviction, and atomic transaction boundaries.
