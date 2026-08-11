-- AlterTable
ALTER TABLE "user" ADD COLUMN     "created_by" UUID,
ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "password_changed_at" TIMESTAMPTZ(6),
ADD COLUMN     "updated_by" UUID;
