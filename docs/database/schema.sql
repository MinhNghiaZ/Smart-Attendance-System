-- =============================================================================
-- Smart Attendance System — Full PostgreSQL DDL Schema
-- Compatible with PostgreSQL 18 + PostGIS + pgvector
-- Use this file to import directly into drawSQL, Eraser.io, QuickDBD, pgAdmin, etc.
-- =============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "vector";

-- -----------------------------------------------------------------------------
-- ENUMS
-- -----------------------------------------------------------------------------
CREATE TYPE "DayOfWeek" AS ENUM (
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'
);

CREATE TYPE "SessionStatus" AS ENUM (
  'scheduled', 'ongoing', 'completed', 'cancelled'
);

CREATE TYPE "AttendanceStatus" AS ENUM (
  'present', 'absent', 'late', 'excused', 'pending'
);

CREATE TYPE "CheckInMethod" AS ENUM (
  'SELF_CHECKIN', 'MANUAL'
);

CREATE TYPE "RecognitionResult" AS ENUM (
  'success', 'failed', 'spoof_detected'
);

CREATE TYPE "DisputeStatus" AS ENUM (
  'pending', 'approved', 'rejected'
);

-- -----------------------------------------------------------------------------
-- 1. role
-- -----------------------------------------------------------------------------
CREATE TABLE "role" (
  "role_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "role_name" VARCHAR(50) NOT NULL UNIQUE
);

-- -----------------------------------------------------------------------------
-- 2. user
-- -----------------------------------------------------------------------------
CREATE TABLE "user" (
  "user_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "role_id" UUID NOT NULL REFERENCES "role"("role_id") ON DELETE RESTRICT,
  "username" VARCHAR(255) NOT NULL UNIQUE,
  "full_name" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) NOT NULL UNIQUE,
  "password" VARCHAR(255) NOT NULL,
  "avatar_url" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "must_change_password" BOOLEAN NOT NULL DEFAULT false,
  "password_changed_at" TIMESTAMPTZ(6),
  "created_by" UUID,
  "updated_by" UUID
);

CREATE INDEX "user_role_id_index" ON "user"("role_id");

-- -----------------------------------------------------------------------------
-- 3. student_profile (1-to-1 extension of user)
-- -----------------------------------------------------------------------------
CREATE TABLE "student_profile" (
  "student_id" UUID PRIMARY KEY REFERENCES "user"("user_id") ON DELETE CASCADE,
  "face_embedding" vector(512),
  "encrypted_image_path" VARCHAR(500),
  "image_mime_type" VARCHAR(50),
  "image_size_bytes" INTEGER,
  "matrix_version" INTEGER NOT NULL DEFAULT 1,
  "registered_at" TIMESTAMPTZ(6),
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------------------------
-- 4. lecturer_profile (1-to-1 extension of user)
-- -----------------------------------------------------------------------------
CREATE TABLE "lecturer_profile" (
  "lecturer_id" UUID PRIMARY KEY REFERENCES "user"("user_id") ON DELETE CASCADE,
  "department" VARCHAR(255)
);

-- -----------------------------------------------------------------------------
-- 5. semester
-- -----------------------------------------------------------------------------
CREATE TABLE "semester" (
  "semester_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "semester_name" VARCHAR(255) NOT NULL,
  "semester_start_date" DATE NOT NULL,
  "semester_end_date" DATE NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT false,
  "code" VARCHAR(50) UNIQUE,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID,
  "updated_by" UUID,
  CONSTRAINT "semester_date_check" CHECK ("semester_end_date" > "semester_start_date")
);

-- -----------------------------------------------------------------------------
-- 6. subject
-- -----------------------------------------------------------------------------
CREATE TABLE "subject" (
  "subject_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" VARCHAR(255) NOT NULL,
  "code" VARCHAR(50) NOT NULL UNIQUE,
  "credit" INTEGER NOT NULL,
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID,
  "updated_by" UUID,
  CONSTRAINT "subject_credit_check" CHECK ("credit" > 0)
);

-- -----------------------------------------------------------------------------
-- 7. room
-- -----------------------------------------------------------------------------
CREATE TABLE "room" (
  "room_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "location" geography(Point, 4326) NOT NULL,
  "radius" INTEGER NOT NULL,
  "room" VARCHAR(255) NOT NULL UNIQUE,
  "building" VARCHAR(255) NOT NULL,
  "floor" INTEGER NOT NULL DEFAULT 1,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID,
  "updated_by" UUID,
  CONSTRAINT "room_radius_check" CHECK ("radius" > 0)
);

CREATE INDEX "room_location_gist_idx" ON "room" USING GIST ("location");

-- -----------------------------------------------------------------------------
-- 8. allowed_network
-- -----------------------------------------------------------------------------
CREATE TABLE "allowed_network" (
  "network_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "network_name" VARCHAR(255) NOT NULL,
  "ip_address" VARCHAR(255) NOT NULL UNIQUE,
  "description" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID,
  "updated_by" UUID
);

-- -----------------------------------------------------------------------------
-- 9. class_section
-- -----------------------------------------------------------------------------
CREATE TABLE "class_section" (
  "section_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "subject_id" UUID NOT NULL REFERENCES "subject"("subject_id") ON DELETE RESTRICT,
  "semester_id" UUID NOT NULL REFERENCES "semester"("semester_id") ON DELETE RESTRICT,
  "lecturer_id" UUID NOT NULL REFERENCES "user"("user_id") ON DELETE RESTRICT,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "class_section_lecturer_id_index" ON "class_section"("lecturer_id");
CREATE INDEX "class_section_subject_id_index" ON "class_section"("subject_id");
CREATE INDEX "class_section_semester_id_index" ON "class_section"("semester_id");

-- -----------------------------------------------------------------------------
-- 10. section_schedule
-- -----------------------------------------------------------------------------
CREATE TABLE "section_schedule" (
  "schedule_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "section_id" UUID NOT NULL REFERENCES "class_section"("section_id") ON DELETE CASCADE,
  "room_id" UUID NOT NULL REFERENCES "room"("room_id") ON DELETE RESTRICT,
  "day_of_week" "DayOfWeek" NOT NULL,
  "start_time" TIME NOT NULL,
  "end_time" TIME NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  CONSTRAINT "section_schedule_time_check" CHECK ("end_time" > "start_time"),
  CONSTRAINT "section_schedule_date_check" CHECK ("end_date" >= "start_date")
);

CREATE INDEX "section_schedule_room_id_index" ON "section_schedule"("room_id");
CREATE INDEX "section_schedule_section_id_index" ON "section_schedule"("section_id");

-- -----------------------------------------------------------------------------
-- 11. enrollment
-- -----------------------------------------------------------------------------
CREATE TABLE "enrollment" (
  "enrollment_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "student_id" UUID NOT NULL REFERENCES "user"("user_id") ON DELETE CASCADE,
  "section_id" UUID NOT NULL REFERENCES "class_section"("section_id") ON DELETE CASCADE,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enrollment_student_section_unique" UNIQUE ("student_id", "section_id")
);

CREATE INDEX "enrollment_section_id_index" ON "enrollment"("section_id");
CREATE INDEX "enrollment_student_id_index" ON "enrollment"("student_id");

-- -----------------------------------------------------------------------------
-- 12. class_session
-- -----------------------------------------------------------------------------
CREATE TABLE "class_session" (
  "session_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "schedule_id" UUID NOT NULL REFERENCES "section_schedule"("schedule_id") ON DELETE CASCADE,
  "session_date" DATE NOT NULL,
  "session_status" "SessionStatus" NOT NULL DEFAULT 'scheduled',
  "started_at" TIMESTAMPTZ(6),
  "ended_at" TIMESTAMPTZ(6),
  "network_validation_enabled" BOOLEAN DEFAULT true,
  "gps_validation_enabled" BOOLEAN DEFAULT true,
  "face_validation_enabled" BOOLEAN DEFAULT true,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "class_session_schedule_date_unique" UNIQUE ("schedule_id", "session_date")
);

CREATE INDEX "class_session_session_date_index" ON "class_session"("session_date");

-- -----------------------------------------------------------------------------
-- 13. attendance
-- -----------------------------------------------------------------------------
CREATE TABLE "attendance" (
  "attendance_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "enrollment_id" UUID NOT NULL REFERENCES "enrollment"("enrollment_id") ON DELETE CASCADE,
  "session_id" UUID NOT NULL REFERENCES "class_session"("session_id") ON DELETE CASCADE,
  "updated_by" UUID REFERENCES "user"("user_id") ON DELETE SET NULL,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "checked_in_at" TIMESTAMPTZ(6),
  "status" "AttendanceStatus" NOT NULL DEFAULT 'pending',
  "check_in_method" "CheckInMethod",
  "note" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_student_session_unique" UNIQUE ("enrollment_id", "session_id")
);

CREATE INDEX "attendance_enrollment_id_index" ON "attendance"("enrollment_id");
CREATE INDEX "attendance_session_id_index" ON "attendance"("session_id");

-- -----------------------------------------------------------------------------
-- 14. attendance_details
-- -----------------------------------------------------------------------------
CREATE TABLE "attendance_details" (
  "detail_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "attendance_id" UUID NOT NULL REFERENCES "attendance"("attendance_id") ON DELETE CASCADE,
  "image_path" VARCHAR(255) NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL,
  "recognition_result" "RecognitionResult" NOT NULL,
  "ip_address" VARCHAR(255) NOT NULL,
  "student_location" geography(Point, 4326) NOT NULL,
  "device_info" VARCHAR(255),
  "captured_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "captured_images_attendance_id_index" ON "attendance_details"("attendance_id");

-- -----------------------------------------------------------------------------
-- 15. attendance_dispute
-- -----------------------------------------------------------------------------
CREATE TABLE "attendance_dispute" (
  "dispute_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "attendance_id" UUID NOT NULL REFERENCES "attendance"("attendance_id") ON DELETE CASCADE,
  "reason" TEXT NOT NULL,
  "evidence_image_path" VARCHAR(255),
  "status" "DisputeStatus" NOT NULL DEFAULT 'pending',
  "lecturer_note" TEXT,
  "resolved_at" TIMESTAMPTZ(6),
  "resolved_by" UUID REFERENCES "user"("user_id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "attendance_dispute_attendance_id_index" ON "attendance_dispute"("attendance_id");

-- -----------------------------------------------------------------------------
-- 16. system_configurations
-- -----------------------------------------------------------------------------
CREATE TABLE "system_configurations" (
  "config_id" VARCHAR(500) PRIMARY KEY,
  "config_value" VARCHAR(500),
  "description" TEXT,
  "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID REFERENCES "user"("user_id") ON DELETE SET NULL
);

-- -----------------------------------------------------------------------------
-- 17. audit_logs
-- -----------------------------------------------------------------------------
CREATE TABLE "audit_logs" (
  "log_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_id" UUID REFERENCES "user"("user_id") ON DELETE SET NULL,
  "session_id" UUID REFERENCES "class_session"("session_id") ON DELETE SET NULL,
  "config_id" VARCHAR(500) REFERENCES "system_configurations"("config_id") ON DELETE SET NULL,
  "action_type" VARCHAR(500) NOT NULL,
  "status" VARCHAR(500),
  "failure_reason" VARCHAR(500),
  "payload_details" JSONB,
  "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "audit_logs_actor_id_index" ON "audit_logs"("actor_id");
CREATE INDEX "audit_logs_session_id_index" ON "audit_logs"("session_id");
CREATE INDEX "audit_logs_created_at_index" ON "audit_logs"("created_at");
