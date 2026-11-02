-- DropIndex
DROP INDEX "room_location_gist_idx";

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "is_two_factor_enabled" BOOLEAN NOT NULL DEFAULT false;
