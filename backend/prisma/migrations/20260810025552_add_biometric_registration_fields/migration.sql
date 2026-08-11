-- DropIndex
DROP INDEX "attendance_details_student_location_gist_idx";

-- DropIndex
DROP INDEX "room_location_gist_idx";

-- DropIndex
DROP INDEX "student_profile_face_embedding_hnsw_idx";

-- AlterTable
ALTER TABLE "student_profile" ADD COLUMN     "encrypted_image_path" VARCHAR(500),
ADD COLUMN     "image_mime_type" VARCHAR(50),
ADD COLUMN     "image_size_bytes" INTEGER,
ADD COLUMN     "matrix_version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "registered_at" TIMESTAMPTZ(6),
ADD COLUMN     "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP;
