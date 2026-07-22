-- Enable required PostgreSQL extensions
-- These must come before any CREATE TABLE that uses extension-provided types
-- (geography, vector). postgis and vector are installed in the Docker image.
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "DayOfWeek" AS ENUM ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('scheduled', 'ongoing', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('present', 'absent', 'late', 'excused', 'pending');

-- CreateEnum
CREATE TYPE "CheckInMethod" AS ENUM ('SELF_CHECKIN', 'MANUAL');

-- CreateEnum
CREATE TYPE "RecognitionResult" AS ENUM ('success', 'failed', 'spoof_detected');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateTable
CREATE TABLE "role" (
    "role_id" UUID NOT NULL DEFAULT uuidv7(),
    "role_name" VARCHAR(50) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "user" (
    "user_id" UUID NOT NULL DEFAULT uuidv7(),
    "role_id" UUID NOT NULL,
    "username" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "avatar_url" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "user_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "student_profile" (
    "student_id" UUID NOT NULL,
    "face_embedding" vector(512),

    CONSTRAINT "student_profile_pkey" PRIMARY KEY ("student_id")
);

-- CreateTable
CREATE TABLE "lecturer_profile" (
    "lecturer_id" UUID NOT NULL,
    "department" VARCHAR(255),

    CONSTRAINT "lecturer_profile_pkey" PRIMARY KEY ("lecturer_id")
);

-- CreateTable
CREATE TABLE "semester" (
    "semester_id" UUID NOT NULL DEFAULT uuidv7(),
    "semester_name" VARCHAR(255) NOT NULL,
    "semester_start_date" DATE NOT NULL,
    "semester_end_date" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "semester_pkey" PRIMARY KEY ("semester_id")
);

-- CreateTable
CREATE TABLE "subject" (
    "subject_id" UUID NOT NULL DEFAULT uuidv7(),
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "credit" INTEGER NOT NULL,

    CONSTRAINT "subject_pkey" PRIMARY KEY ("subject_id")
);

-- CreateTable
CREATE TABLE "room" (
    "room_id" UUID NOT NULL DEFAULT uuidv7(),
    "location" geography(Point,4326) NOT NULL,
    "radius" INTEGER NOT NULL,
    "room" VARCHAR(255) NOT NULL,
    "building" VARCHAR(255) NOT NULL,

    CONSTRAINT "room_pkey" PRIMARY KEY ("room_id")
);

-- CreateTable
CREATE TABLE "allowed_network" (
    "network_id" UUID NOT NULL DEFAULT uuidv7(),
    "network_name" VARCHAR(255) NOT NULL,
    "ip_address" VARCHAR(255) NOT NULL,

    CONSTRAINT "allowed_network_pkey" PRIMARY KEY ("network_id")
);

-- CreateTable
CREATE TABLE "class_section" (
    "section_id" UUID NOT NULL DEFAULT uuidv7(),
    "subject_id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "lecturer_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_section_pkey" PRIMARY KEY ("section_id")
);

-- CreateTable
CREATE TABLE "section_schedule" (
    "schedule_id" UUID NOT NULL DEFAULT uuidv7(),
    "section_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "day_of_week" "DayOfWeek" NOT NULL,
    "start_time" TIME NOT NULL,
    "end_time" TIME NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,

    CONSTRAINT "section_schedule_pkey" PRIMARY KEY ("schedule_id")
);

-- CreateTable
CREATE TABLE "enrollment" (
    "enrollment_id" UUID NOT NULL DEFAULT uuidv7(),
    "student_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_pkey" PRIMARY KEY ("enrollment_id")
);

-- CreateTable
CREATE TABLE "class_session" (
    "session_id" UUID NOT NULL DEFAULT uuidv7(),
    "schedule_id" UUID NOT NULL,
    "session_date" DATE NOT NULL,
    "session_status" "SessionStatus" NOT NULL DEFAULT 'scheduled',
    "started_at" TIMESTAMPTZ(6),
    "ended_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "network_validation_enabled" BOOLEAN DEFAULT true,
    "gps_validation_enabled" BOOLEAN DEFAULT true,
    "face_validation_enabled" BOOLEAN DEFAULT true,

    CONSTRAINT "class_session_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "attendance_id" UUID NOT NULL DEFAULT uuidv7(),
    "enrollment_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "checked_in_at" TIMESTAMPTZ(6),
    "status" "AttendanceStatus" NOT NULL DEFAULT 'pending',
    "check_in_method" "CheckInMethod",
    "note" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("attendance_id")
);

-- CreateTable
CREATE TABLE "attendance_details" (
    "detail_id" UUID NOT NULL DEFAULT uuidv7(),
    "attendance_id" UUID NOT NULL,
    "image_path" VARCHAR(255) NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "recognition_result" "RecognitionResult" NOT NULL,
    "ip_address" VARCHAR(255) NOT NULL,
    "student_location" geography(Point,4326) NOT NULL,
    "device_info" VARCHAR(255),
    "captured_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_details_pkey" PRIMARY KEY ("detail_id")
);

-- CreateTable
CREATE TABLE "attendance_dispute" (
    "dispute_id" UUID NOT NULL DEFAULT uuidv7(),
    "attendance_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence_image_path" VARCHAR(255),
    "status" "DisputeStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lecturer_note" TEXT,
    "resolved_at" TIMESTAMPTZ(6),
    "resolved_by" UUID,

    CONSTRAINT "attendance_dispute_pkey" PRIMARY KEY ("dispute_id")
);

-- CreateTable
CREATE TABLE "system_configurations" (
    "config_id" VARCHAR(500) NOT NULL,
    "config_value" VARCHAR(500),
    "description" TEXT,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,

    CONSTRAINT "system_configurations_pkey" PRIMARY KEY ("config_id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "log_id" UUID NOT NULL DEFAULT uuidv7(),
    "actor_id" UUID,
    "session_id" UUID,
    "config_id" VARCHAR(500),
    "action_type" VARCHAR(500) NOT NULL,
    "status" VARCHAR(500),
    "failure_reason" VARCHAR(500),
    "payload_details" JSONB,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("log_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "role_role_name_key" ON "role"("role_name");

-- CreateIndex
CREATE UNIQUE INDEX "user_username_key" ON "user"("username");

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "user_role_id_index" ON "user"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "subject_code_key" ON "subject"("code");

-- CreateIndex
CREATE UNIQUE INDEX "allowed_network_ip_address_key" ON "allowed_network"("ip_address");

-- CreateIndex
CREATE INDEX "class_section_lecturer_id_index" ON "class_section"("lecturer_id");

-- CreateIndex
CREATE INDEX "class_section_subject_id_index" ON "class_section"("subject_id");

-- CreateIndex
CREATE INDEX "class_section_semester_id_index" ON "class_section"("semester_id");

-- CreateIndex
CREATE INDEX "section_schedule_room_id_index" ON "section_schedule"("room_id");

-- CreateIndex
CREATE INDEX "section_schedule_section_id_index" ON "section_schedule"("section_id");

-- CreateIndex
CREATE INDEX "enrollment_section_id_index" ON "enrollment"("section_id");

-- CreateIndex
CREATE INDEX "enrollment_student_id_index" ON "enrollment"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollment_student_section_unique" ON "enrollment"("student_id", "section_id");

-- CreateIndex
CREATE INDEX "class_session_session_date_index" ON "class_session"("session_date");

-- CreateIndex
CREATE UNIQUE INDEX "class_session_schedule_date_unique" ON "class_session"("schedule_id", "session_date");

-- CreateIndex
CREATE INDEX "attendance_enrollment_id_index" ON "attendance"("enrollment_id");

-- CreateIndex
CREATE INDEX "attendance_session_id_index" ON "attendance"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_student_session_unique" ON "attendance"("enrollment_id", "session_id");

-- CreateIndex
CREATE INDEX "captured_images_attendance_id_index" ON "attendance_details"("attendance_id");

-- CreateIndex
CREATE INDEX "attendance_dispute_attendance_id_index" ON "attendance_dispute"("attendance_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_index" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "audit_logs_session_id_index" ON "audit_logs"("session_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_index" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profile" ADD CONSTRAINT "student_profile_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lecturer_profile" ADD CONSTRAINT "lecturer_profile_lecturer_id_fkey" FOREIGN KEY ("lecturer_id") REFERENCES "user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_section" ADD CONSTRAINT "class_section_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subject"("subject_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_section" ADD CONSTRAINT "class_section_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semester"("semester_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_section" ADD CONSTRAINT "class_section_lecturer_id_fkey" FOREIGN KEY ("lecturer_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_schedule" ADD CONSTRAINT "section_schedule_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "class_section"("section_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_schedule" ADD CONSTRAINT "section_schedule_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "room"("room_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "user"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "class_section"("section_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "section_schedule"("schedule_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollment"("enrollment_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "class_session"("session_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "user"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_details" ADD CONSTRAINT "attendance_details_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance"("attendance_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_dispute" ADD CONSTRAINT "attendance_dispute_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance"("attendance_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_dispute" ADD CONSTRAINT "attendance_dispute_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "user"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_configurations" ADD CONSTRAINT "system_configurations_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "user"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "class_session"("session_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "system_configurations"("config_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- =============================================================================
-- Extension-specific indexes (Prisma cannot generate these automatically)
-- =============================================================================

-- HNSW index on face_embedding for fast approximate cosine similarity search
-- Used by AI inference layer for face recognition (pgvector <=> operator)
CREATE INDEX "student_profile_face_embedding_hnsw_idx"
    ON "student_profile" USING hnsw (face_embedding vector_cosine_ops);

-- GiST index on room.location for spatial queries (ST_DWithin geofencing)
CREATE INDEX "room_location_gist_idx"
    ON "room" USING GIST (location);

-- GiST index on attendance_details.student_location for spatial queries
CREATE INDEX "attendance_details_student_location_gist_idx"
    ON "attendance_details" USING GIST (student_location);

-- =============================================================================
-- CHECK constraints (Prisma cannot generate these natively)
-- =============================================================================

-- semester: end date must be strictly after start date
ALTER TABLE "semester"
    ADD CONSTRAINT "semester_date_check"
    CHECK (semester_end_date > semester_start_date);

-- subject: course credit must be positive
ALTER TABLE "subject"
    ADD CONSTRAINT "subject_credit_check"
    CHECK (credit > 0);

-- room: geofence radius must be positive (metres)
ALTER TABLE "room"
    ADD CONSTRAINT "room_radius_check"
    CHECK (radius > 0);

-- section_schedule: end_time must be after start_time
ALTER TABLE "section_schedule"
    ADD CONSTRAINT "section_schedule_time_check"
    CHECK (end_time > start_time);

-- section_schedule: end_date must be on or after start_date
ALTER TABLE "section_schedule"
    ADD CONSTRAINT "section_schedule_date_check"
    CHECK (end_date >= start_date);
