-- AlterTable
ALTER TABLE "class_section" ADD COLUMN "early_buffer_minutes" INTEGER,
ADD COLUMN "grace_period_minutes" INTEGER,
ADD COLUMN "max_late_minutes" INTEGER;

-- AlterTable
ALTER TABLE "class_session" ADD COLUMN "early_buffer_minutes" INTEGER,
ADD COLUMN "grace_period_minutes" INTEGER,
ADD COLUMN "max_late_minutes" INTEGER;

-- Constraints
ALTER TABLE "class_section"
  ADD CONSTRAINT "class_section_early_buffer_minutes_check" CHECK (early_buffer_minutes IS NULL OR (early_buffer_minutes >= 0 AND early_buffer_minutes <= 60)),
  ADD CONSTRAINT "class_section_grace_period_minutes_check" CHECK (grace_period_minutes IS NULL OR (grace_period_minutes >= 0 AND grace_period_minutes <= 180)),
  ADD CONSTRAINT "class_section_max_late_minutes_check" CHECK (
    max_late_minutes IS NULL OR (
      max_late_minutes >= 0 AND max_late_minutes <= 180 AND
      (grace_period_minutes IS NULL OR max_late_minutes >= grace_period_minutes)
    )
  );

ALTER TABLE "class_session"
  ADD CONSTRAINT "class_session_early_buffer_minutes_check" CHECK (early_buffer_minutes IS NULL OR (early_buffer_minutes >= 0 AND early_buffer_minutes <= 60)),
  ADD CONSTRAINT "class_session_grace_period_minutes_check" CHECK (grace_period_minutes IS NULL OR (grace_period_minutes >= 0 AND grace_period_minutes <= 180)),
  ADD CONSTRAINT "class_session_max_late_minutes_check" CHECK (
    max_late_minutes IS NULL OR (
      max_late_minutes >= 0 AND max_late_minutes <= 180 AND
      (grace_period_minutes IS NULL OR max_late_minutes >= grace_period_minutes)
    )
  );
