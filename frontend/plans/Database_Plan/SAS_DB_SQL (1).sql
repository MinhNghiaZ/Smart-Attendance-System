CREATE SCHEMA `smart_attendance` ;
USE `smart_attendance` ;
-- ==========================================
-- 1. BẢNG DANH MỤC & MASTER DATA
-- ==========================================

CREATE TABLE `role` (
    `role_id` VARCHAR(255) NOT NULL,
    `role_name` VARCHAR(50) NOT NULL UNIQUE, -- VD: 'admin', 'lecturer', 'student', 'v.v.v'
    PRIMARY KEY (`role_id`)
);

CREATE TABLE `user` (
    `user_id` VARCHAR(255) NOT NULL,
    `username` VARCHAR(255) NOT NULL UNIQUE,
    `full_name` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL UNIQUE,
    `password` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`user_id`)
);

CREATE TABLE `user_role` (
    `user_id` VARCHAR(255) NOT NULL,
    `role_id` VARCHAR(255) NOT NULL,
    PRIMARY KEY (`user_id`, `role_id`)
);

CREATE TABLE `semester` (
    `semester_id` VARCHAR(255) NOT NULL,
    `semester_name` VARCHAR(255) NOT NULL, -- VD: 'Fall 2026'
    `semester_start_date` DATE NOT NULL,
    `semester_end_date` DATE NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (`semester_id`),
    CONSTRAINT `chk_semester_dates` CHECK (`semester_start_date` < `semester_end_date`)
);

CREATE TABLE `subject` (
    `subject_id` VARCHAR(255) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `code` VARCHAR(50) NOT NULL UNIQUE,
    `credit` INT NOT NULL,
    PRIMARY KEY (`subject_id`)
);

CREATE TABLE `room` (
    `room_id` VARCHAR(255) NOT NULL,
    `latitude` DECIMAL(11, 8) NOT NULL, -- Đã sửa độ chính xác GPS
    `longitude` DECIMAL(11, 8) NOT NULL,
    `radius` INT NOT NULL,
    `room` VARCHAR(255) NOT NULL,
    `building` VARCHAR(255) NOT NULL,
    PRIMARY KEY (`room_id`)
);

-- ==========================================
-- 2. BẢNG PROFILE (1-1 VỚI USER)
-- ==========================================

CREATE TABLE `student_profile` (
    `student_id` VARCHAR(255) NOT NULL,
    `face_embedding` BLOB NOT NULL, -- Giữ nguyên JSON như bạn chốt
    PRIMARY KEY (`student_id`)
);

CREATE TABLE `lecturer_profile` (
    `lecturer_id` VARCHAR(255) NOT NULL,
    `department` VARCHAR(255) NULL,
    PRIMARY KEY (`lecturer_id`)
);

-- ==========================================
-- 3. BẢNG NGHIỆP VỤ (LỚP & LỊCH HỌC TÁCH BIỆT)
-- ==========================================

-- Thông tin chung của lớp học phần
CREATE TABLE `class_section` (
    `section_id` VARCHAR(255) NOT NULL,
    `subject_id` VARCHAR(255) NOT NULL,
    `semester_id` VARCHAR(255) NOT NULL, -- Đưa semester_id về đây thay vì ở enrollment
    `lecturer_id` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`section_id`)
);

-- Cấu hình thời khóa biểu lặp lại (Hỗ trợ 1 lớp có nhiều ca học khác ngày)
CREATE TABLE `section_schedule` (
    `schedule_id` VARCHAR(255) NOT NULL,
    `section_id` VARCHAR(255) NOT NULL,
    `room_id` VARCHAR(255) NOT NULL,
    `day_of_week` ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday') NOT NULL,
    `start_time` TIME NOT NULL,
    `end_time` TIME NOT NULL,
    `start_date` DATE NOT NULL,
    `end_date` DATE NOT NULL,
    PRIMARY KEY (`schedule_id`),
    CONSTRAINT `chk_schedule_time` CHECK (`start_time` < `end_time`),
    CONSTRAINT `chk_schedule_date` CHECK (`start_date` <= `end_date`)
);

CREATE TABLE `enrollment` (
    `enrollment_id` VARCHAR(255) NOT NULL,
    `student_id` VARCHAR(255) NOT NULL,
    `section_id` VARCHAR(255) NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`enrollment_id`),
    UNIQUE `unique_student_section` (`student_id`, `section_id`)
);

-- Buổi học thực tế diễn ra vào ngày cụ thể
CREATE TABLE `class_session` (
    `session_id` VARCHAR(255) NOT NULL,
    `schedule_id` VARCHAR(255) NOT NULL,
    `session_date` DATE NOT NULL,
    `session_status` ENUM('scheduled', 'ongoing', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
    `started_at` TIMESTAMP NULL,
    `ended_at` TIMESTAMP NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`session_id`),
    UNIQUE `unique_schedule_date` (`schedule_id`, `session_date`)
);

-- ==========================================
-- 4. BẢNG GIAO DỊCH (ĐIỂM DANH & HÌNH ẢNH)
-- ==========================================

CREATE TABLE `attendance` (
    `attendance_id` VARCHAR(255) NOT NULL,
    `enrollment_id` VARCHAR(255) NOT NULL,
    `session_id` VARCHAR(255) NOT NULL,
    -- Đã xóa student_id thừa
    `checked_in_at` TIMESTAMP NULL,
    `status` ENUM('present', 'absent', 'late', 'excused', 'pending') NOT NULL DEFAULT 'pending',
    `check_in_method` ENUM('face_recognition', 'location', 'manual') NULL,
    `note` VARCHAR(255) NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`attendance_id`),
    UNIQUE `unique_enrollment_session` (`enrollment_id`, `session_id`)
);

CREATE TABLE `captured_images` (
    `image_id` VARCHAR(255) NOT NULL,
    `attendance_id` VARCHAR(255) NOT NULL,
    -- Đã xóa student_id và session_id thừa
    `image_path` VARCHAR(255) NOT NULL,
    `confidence` FLOAT NOT NULL,
    `recognition_result` ENUM('success', 'failed', 'spoof_detected') NOT NULL,
    `ip_address` VARCHAR(255) NOT NULL,
    `device_info` VARCHAR(255) NULL, -- Giữ nguyên như bạn chốt
    `captured_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`image_id`)
);

-- ==========================================
-- 5. THIẾT LẬP KHÓA NGOẠI (KÈM ON DELETE POLICY)
-- ==========================================

-- Quyền & User
ALTER TABLE `user_role` ADD CONSTRAINT `fk_userrole_user` FOREIGN KEY (`user_id`) REFERENCES `user`(`user_id`) ON DELETE CASCADE;
ALTER TABLE `user_role` ADD CONSTRAINT `fk_userrole_role` FOREIGN KEY (`role_id`) REFERENCES `role`(`role_id`) ON DELETE RESTRICT;

-- Profile (Xóa user là bay profile)
ALTER TABLE `student_profile` ADD CONSTRAINT `fk_student_user` FOREIGN KEY (`student_id`) REFERENCES `user`(`user_id`) ON DELETE CASCADE;
ALTER TABLE `lecturer_profile` ADD CONSTRAINT `fk_lecturer_user` FOREIGN KEY (`lecturer_id`) REFERENCES `user`(`user_id`) ON DELETE CASCADE;

-- Lớp học phần (RESTRICT để bảo vệ dữ liệu, cấm xóa môn/học kỳ nếu đang có lớp)
ALTER TABLE `class_section` ADD CONSTRAINT `fk_section_subject` FOREIGN KEY (`subject_id`) REFERENCES `subject`(`subject_id`) ON DELETE RESTRICT;
ALTER TABLE `class_section` ADD CONSTRAINT `fk_section_semester` FOREIGN KEY (`semester_id`) REFERENCES `semester`(`semester_id`) ON DELETE RESTRICT;
ALTER TABLE `class_section` ADD CONSTRAINT `fk_section_lecturer` FOREIGN KEY (`lecturer_id`) REFERENCES `user`(`user_id`) ON DELETE RESTRICT;

-- Lịch học
ALTER TABLE `section_schedule` ADD CONSTRAINT `fk_schedule_section` FOREIGN KEY (`section_id`) REFERENCES `class_section`(`section_id`) ON DELETE CASCADE;
ALTER TABLE `section_schedule` ADD CONSTRAINT `fk_schedule_room` FOREIGN KEY (`room_id`) REFERENCES `room`(`room_id`) ON DELETE RESTRICT;

-- Đăng ký học (Cấm xóa sinh viên/lớp nếu đã ghi nhận đăng ký)
ALTER TABLE `enrollment` ADD CONSTRAINT `fk_enrollment_student` FOREIGN KEY (`student_id`) REFERENCES `user`(`user_id`) ON DELETE RESTRICT;
ALTER TABLE `enrollment` ADD CONSTRAINT `fk_enrollment_section` FOREIGN KEY (`section_id`) REFERENCES `class_section`(`section_id`) ON DELETE RESTRICT;

-- Buổi học
ALTER TABLE `class_session` ADD CONSTRAINT `fk_session_schedule` FOREIGN KEY (`schedule_id`) REFERENCES `section_schedule`(`schedule_id`) ON DELETE CASCADE;

-- Điểm danh (Xóa buổi học hoặc xóa đăng ký thì điểm danh cũng biến mất)
ALTER TABLE `attendance` ADD CONSTRAINT `fk_attendance_enrollment` FOREIGN KEY (`enrollment_id`) REFERENCES `enrollment`(`enrollment_id`) ON DELETE CASCADE;
ALTER TABLE `attendance` ADD CONSTRAINT `fk_attendance_session` FOREIGN KEY (`session_id`) REFERENCES `class_session`(`session_id`) ON DELETE CASCADE;

-- Hình ảnh (Xóa điểm danh thì bay ảnh để dọn dung lượng)
ALTER TABLE `captured_images` ADD CONSTRAINT `fk_images_attendance` FOREIGN KEY (`attendance_id`) REFERENCES `attendance`(`attendance_id`) ON DELETE CASCADE;

-- ==========================================
-- 6. TẠO INDEX ĐỂ TỐI ƯU TỐC ĐỘ TRUY VẤN (PERFORMANCE)
-- ==========================================

CREATE INDEX `idx_enrollment_student` ON `enrollment`(`student_id`);
CREATE INDEX `idx_enrollment_section` ON `enrollment`(`section_id`);
CREATE INDEX `idx_class_section_lecturer` ON `class_section`(`lecturer_id`);
CREATE INDEX `idx_section_schedule_room` ON `section_schedule`(`room_id`);
CREATE INDEX `idx_class_session_date` ON `class_session`(`session_date`);
CREATE INDEX `idx_attendance_enrollment` ON `attendance`(`enrollment_id`);
CREATE INDEX `idx_attendance_session` ON `attendance`(`session_id`);
CREATE INDEX `idx_captured_images_attendance` ON `captured_images`(`attendance_id`);