/**
 * Cleanup script to remove benchmark test users, attendance records, and encrypted storage files.
 */

import { PrismaClient } from './src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

dotenv.config({ path: path.join(__dirname, '.env') });

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function cleanupBenchmarkData() {
  console.log('🧹 CLEANING UP BENCHMARK ARTIFACTS AND DATABASE RECORDS...');

  try {
    // 1. Find all benchmark test users
    const benchUsers = await prisma.user.findMany({
      where: { username: { startsWith: 'bench_stu' } },
      select: { userId: true, username: true },
    });

    const benchUserIds = benchUsers.map((u) => u.userId);
    console.log(`[DB] Found ${benchUserIds.length} benchmark test users to clean up.`);

    if (benchUserIds.length > 0) {
      // Delete attendance_details
      const deletedDetails = await prisma.attendanceDetail.deleteMany({
        where: {
          attendance: {
            enrollment: {
              studentId: { in: benchUserIds },
            },
          },
        },
      });
      console.log(`[DB] Deleted ${deletedDetails.count} attendance_detail records.`);

      // Delete attendances
      const deletedAttendances = await prisma.attendance.deleteMany({
        where: {
          enrollment: {
            studentId: { in: benchUserIds },
          },
        },
      });
      console.log(`[DB] Deleted ${deletedAttendances.count} attendance records.`);

      // Delete enrollments
      const deletedEnrollments = await prisma.enrollment.deleteMany({
        where: { studentId: { in: benchUserIds } },
      });
      console.log(`[DB] Deleted ${deletedEnrollments.count} enrollment records.`);

      // Delete student_profiles
      const deletedProfiles = await prisma.studentProfile.deleteMany({
        where: { studentId: { in: benchUserIds } },
      });
      console.log(`[DB] Deleted ${deletedProfiles.count} student_profile records.`);

      // Delete users
      const deletedUsers = await prisma.user.deleteMany({
        where: { userId: { in: benchUserIds } },
      });
      console.log(`[DB] Deleted ${deletedUsers.count} user records.`);
    }

    // 2. Clean encrypted files in backend/storage/attendance
    const storageAttendanceDir = path.join(__dirname, 'storage/attendance');
    if (fs.existsSync(storageAttendanceDir)) {
      console.log(`[FS] Cleaning storage directory: ${storageAttendanceDir}`);
      fs.rmSync(storageAttendanceDir, { recursive: true, force: true });
      fs.mkdirSync(storageAttendanceDir, { recursive: true });
      console.log(`[FS] Cleaned and reset ${storageAttendanceDir}`);
    }

    console.log('✨ CLEANUP COMPLETED SUCCESSFULLY!\n');
  } catch (err) {
    console.error('❌ Error during cleanup:', err);
  } finally {
    await prisma.$disconnect();
  }
}

cleanupBenchmarkData();
