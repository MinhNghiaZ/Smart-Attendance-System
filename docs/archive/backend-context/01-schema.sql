-- =====================================================================
-- Smart Attendance System — Final Production Schema.sql
-- Optimized for PostgreSQL 18 + PostGIS 3.6 + pgvector v0.8.3
-- Fully aligned with Capstone Project Specs & Business Workflows
-- =====================================================================

-- 1. role
CREATE TABLE "role" (
    role_id   UUID PRIMARY KEY DEFAULT uuidv7(),
    role_name VARCHAR(50) NOT NULL UNIQUE
);

-- 2. user
CREATE TABLE "user" (
    user_id    UUID PRIMARY KEY DEFAULT uuidv7(),
    role_id    UUID NOT NULL REFERENCES "role"(role_id) ON DELETE RESTRICT,
    username   VARCHAR(255) NOT NULL UNIQUE,
    full_name  VARCHAR(255) NOT NULL,
    email      VARCHAR(255) NOT NULL UNIQUE,
    password   VARCHAR(255) NOT NULL,
    avatar_url VARCHAR(255), -- Kept: Added per Table 2 Specification
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    is_active  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX user_role_id_index ON "user"(role_id);

-- 3. student_profile (1-1 extension of user)
CREATE TABLE student_profile (
    student_id     UUID PRIMARY KEY REFERENCES "user"(user_id) ON DELETE CASCADE,
    face_embedding VECTOR(512)
);

CREATE INDEX student_profile_face_embedding_hnsw_idx
    ON student_profile USING hnsw (face_embedding vector_cosine_ops);

-- 4. lecturer_profile (1-1 extension of user)
CREATE TABLE lecturer_profile (
    lecturer_id UUID PRIMARY KEY REFERENCES "user"(user_id) ON DELETE CASCADE,
    department  VARCHAR(255)
);

-- 5. semester
CREATE TABLE semester (
    semester_id         UUID PRIMARY KEY DEFAULT uuidv7(),
    semester_name       VARCHAR(255) NOT NULL,
    semester_start_date DATE NOT NULL,
    semester_end_date   DATE NOT NULL,
    is_active           BOOLEAN NOT NULL DEFAULT FALSE,
    CHECK (semester_end_date > semester_start_date)
);

-- 6. subject
CREATE TABLE subject (
    subject_id UUID PRIMARY KEY DEFAULT uuidv7(),
    name       VARCHAR(255) NOT NULL,
    code       VARCHAR(50) NOT NULL UNIQUE,
    credit     INT NOT NULL CHECK (credit > 0)
);

-- 7. room
CREATE TABLE room (
    room_id  UUID PRIMARY KEY DEFAULT uuidv7(),
    location GEOGRAPHY(Point, 4326) NOT NULL,
    radius   INT NOT NULL CHECK (radius > 0),
    room     VARCHAR(255) NOT NULL,
    building VARCHAR(255) NOT NULL
);

CREATE INDEX room_location_gist_idx ON room USING GIST (location);

-- 8. allowed_network
CREATE TABLE allowed_network (
    network_id   UUID PRIMARY KEY DEFAULT uuidv7(),
    network_name VARCHAR(255) NOT NULL,
    ip_address   VARCHAR(255) NOT NULL UNIQUE
);

-- 9. class_section
CREATE TABLE class_section (
    section_id  UUID PRIMARY KEY DEFAULT uuidv7(),
    subject_id  UUID NOT NULL REFERENCES subject(subject_id) ON DELETE RESTRICT,
    semester_id UUID NOT NULL REFERENCES semester(semester_id) ON DELETE RESTRICT,
    lecturer_id UUID NOT NULL REFERENCES "user"(user_id) ON DELETE RESTRICT, -- FIXED: Reverted to original spec to allow loose coupling
    created_at  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX class_section_lecturer_id_index ON class_section(lecturer_id);
CREATE INDEX class_section_subject_id_index ON class_section(subject_id);
CREATE INDEX class_section_semester_id_index ON class_section(semester_id);

-- 10. section_schedule
CREATE TABLE section_schedule (
    schedule_id UUID PRIMARY KEY DEFAULT uuidv7(),
    section_id  UUID NOT NULL REFERENCES class_section(section_id) ON DELETE CASCADE,
    room_id     UUID NOT NULL REFERENCES room(room_id) ON DELETE RESTRICT,
    day_of_week VARCHAR(15) NOT NULL
        CHECK (day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
    start_time  TIME NOT NULL,
    end_time    TIME NOT NULL,
    start_date  DATE NOT NULL,
    end_date    DATE NOT NULL,
    CHECK (end_time > start_time),
    CHECK (end_date >= start_date)
);

CREATE INDEX section_schedule_room_id_index ON section_schedule(room_id);
CREATE INDEX section_schedule_section_id_index ON section_schedule(section_id);

-- 11. enrollment
CREATE TABLE enrollment (
    enrollment_id UUID PRIMARY KEY DEFAULT uuidv7(),
    student_id    UUID NOT NULL REFERENCES "user"(user_id) ON DELETE CASCADE, -- FIXED: Reverted to original spec to allow seamless Excel bulk imports
    section_id    UUID NOT NULL REFERENCES class_section(section_id) ON DELETE CASCADE,
    created_at    TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT enrollment_student_section_unique UNIQUE (student_id, section_id)
);

CREATE INDEX enrollment_section_id_index ON enrollment(section_id);
CREATE INDEX enrollment_student_id_index ON enrollment(student_id);

-- 12. class_session
CREATE TABLE class_session (
    session_id                  UUID PRIMARY KEY DEFAULT uuidv7(),
    schedule_id                 UUID NOT NULL REFERENCES section_schedule(schedule_id) ON DELETE CASCADE,
    session_date                DATE NOT NULL,
    session_status              VARCHAR(20) NOT NULL DEFAULT 'scheduled'
        CHECK (session_status IN ('scheduled','ongoing','completed','cancelled')),
    started_at                  TIMESTAMPTZ,
    ended_at                    TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at                  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    network_validation_enabled  BOOLEAN DEFAULT TRUE,
    gps_validation_enabled      BOOLEAN DEFAULT TRUE,
    face_validation_enabled     BOOLEAN DEFAULT TRUE,
    CONSTRAINT class_session_schedule_date_unique UNIQUE (schedule_id, session_date)
);

CREATE INDEX class_session_session_date_index ON class_session(session_date);

-- 13. attendance
CREATE TABLE attendance (
    attendance_id   UUID PRIMARY KEY DEFAULT uuidv7(),
    enrollment_id   UUID NOT NULL REFERENCES enrollment(enrollment_id) ON DELETE CASCADE,
    session_id      UUID NOT NULL REFERENCES class_session(session_id) ON DELETE CASCADE,
    updated_by      UUID REFERENCES "user"(user_id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    checked_in_at   TIMESTAMPTZ,
    status          VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('present','absent','late','excused','pending')),
    check_in_method VARCHAR(20)
        CHECK (check_in_method IN ('SELF_CHECKIN','MANUAL')), -- Kept: Aligned with Table 13 System specs
    note            VARCHAR(255),
    created_at      TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT attendance_student_session_unique UNIQUE (enrollment_id, session_id)
);

CREATE INDEX attendance_enrollment_id_index ON attendance(enrollment_id);
CREATE INDEX attendance_session_id_index ON attendance(session_id);

-- 14. attendance_details
CREATE TABLE attendance_details (
    detail_id          UUID PRIMARY KEY DEFAULT uuidv7(),
    attendance_id      UUID NOT NULL REFERENCES attendance(attendance_id) ON DELETE CASCADE,
    image_path         VARCHAR(255) NOT NULL,
    confidence         FLOAT NOT NULL,
    recognition_result VARCHAR(20) NOT NULL
        CHECK (recognition_result IN ('success','failed','spoof_detected')),
    ip_address         VARCHAR(255) NOT NULL,
    student_location   GEOGRAPHY(Point, 4326) NOT NULL,
    device_info        VARCHAR(255),
    captured_at        TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX captured_images_attendance_id_index ON attendance_details(attendance_id);
CREATE INDEX attendance_details_student_location_gist_idx ON attendance_details USING GIST (student_location);

-- 15. attendance_dispute
CREATE TABLE attendance_dispute (
    dispute_id          UUID PRIMARY KEY DEFAULT uuidv7(),
    attendance_id       UUID NOT NULL REFERENCES attendance(attendance_id) ON DELETE CASCADE,
    reason              TEXT NOT NULL,
    evidence_image_path VARCHAR(255),
    status              VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','approved','rejected')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lecturer_note       TEXT,
    resolved_at         TIMESTAMPTZ,
    resolved_by         UUID REFERENCES "user"(user_id) ON DELETE SET NULL
);

CREATE INDEX attendance_dispute_attendance_id_index ON attendance_dispute(attendance_id);

-- 16. system_configurations
CREATE TABLE system_configurations (
    config_id    VARCHAR(500) PRIMARY KEY,
    config_value VARCHAR(500),
    description  TEXT,
    updated_at   TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP, -- Kept: Converted to TIMESTAMPTZ per Table 16
    updated_by   UUID REFERENCES "user"(user_id) ON DELETE SET NULL
);

-- 17. audit_logs
CREATE TABLE audit_logs (
    log_id          UUID PRIMARY KEY DEFAULT uuidv7(),
    actor_id        UUID REFERENCES "user"(user_id) ON DELETE SET NULL,
    session_id      UUID REFERENCES class_session(session_id) ON DELETE SET NULL,
    config_id       VARCHAR(500) REFERENCES system_configurations(config_id) ON DELETE SET NULL,
    action_type     VARCHAR(500) NOT NULL,
    status          VARCHAR(500),
    failure_reason  VARCHAR(500),
    payload_details JSONB,
    created_at      TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX audit_logs_actor_id_index ON audit_logs(actor_id);
CREATE INDEX audit_logs_session_id_index ON audit_logs(session_id);
CREATE INDEX audit_logs_created_at_index ON audit_logs(created_at);