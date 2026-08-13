-- Academic Master Data — Migration-Safe Schema Additions
-- Phase 1: Add new columns to room, allowed_network, subject, and semester tables.
-- All columns use IF NOT EXISTS or defaults to be safe for existing data.

-- ── room table ────────────────────────────────────────────────────────────────
-- AlterTable
ALTER TABLE "room" ADD COLUMN IF NOT EXISTS "floor" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "created_by" UUID,
ADD COLUMN IF NOT EXISTS "updated_by" UUID;

-- CreateIndex (preserving existing index name to prevent duplicate creation)
CREATE INDEX IF NOT EXISTS "room_location_gist_idx" ON "room" USING GIST (location);

-- AddConstraint: radius must be > 0
ALTER TABLE "room" DROP CONSTRAINT IF EXISTS "room_radius_check";
ALTER TABLE "room" ADD CONSTRAINT "room_radius_check" CHECK (radius > 0);

-- CreateUniqueIndex on room.room column (room code)
CREATE UNIQUE INDEX IF NOT EXISTS "room_room_key" ON "room"("room");

-- ── allowed_network table ────────────────────────────────────────────────────
-- AlterTable
ALTER TABLE "allowed_network" ADD COLUMN IF NOT EXISTS "description" TEXT,
ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "created_by" UUID,
ADD COLUMN IF NOT EXISTS "updated_by" UUID;

-- ── subject table ─────────────────────────────────────────────────────────────
-- AlterTable
ALTER TABLE "subject" ADD COLUMN IF NOT EXISTS "description" TEXT,
ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "created_by" UUID,
ADD COLUMN IF NOT EXISTS "updated_by" UUID;

-- AddConstraint: credit must be > 0
ALTER TABLE "subject" DROP CONSTRAINT IF EXISTS "subject_credit_check";
ALTER TABLE "subject" ADD CONSTRAINT "subject_credit_check" CHECK (credit > 0);

-- ── semester table ────────────────────────────────────────────────────────────
-- AlterTable
ALTER TABLE "semester" ADD COLUMN IF NOT EXISTS "code" VARCHAR(50),
ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS "created_by" UUID,
ADD COLUMN IF NOT EXISTS "updated_by" UUID;

-- CreateUniqueIndex on semester.code (nullable, no unique constraint on NULLs in Postgres)
CREATE UNIQUE INDEX IF NOT EXISTS "semester_code_key" ON "semester"("code");

-- AddConstraint: end date must be after start date
ALTER TABLE "semester" DROP CONSTRAINT IF EXISTS "semester_date_check";
ALTER TABLE "semester" ADD CONSTRAINT "semester_date_check" CHECK (semester_end_date > semester_start_date);
