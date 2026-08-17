import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, SessionStatus } from '../src/generated/prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🔄 Resetting all attendance records across all classes...');

  // 1. Delete all attendance disputes
  const deletedDisputes = await prisma.attendanceDispute.deleteMany({});
  console.log(`🗑️ Deleted ${deletedDisputes.count} attendance disputes.`);

  // 2. Delete all attendance details
  const deletedDetails = await prisma.attendanceDetail.deleteMany({});
  console.log(`🗑️ Deleted ${deletedDetails.count} attendance details.`);

  // 3. Delete all attendances
  const deletedAttendances = await prisma.attendance.deleteMany({});
  console.log(`🗑️ Deleted ${deletedAttendances.count} attendance records.`);

  // 4. Reset today and active sessions to 'scheduled' state
  const updatedSessions = await prisma.classSession.updateMany({
    where: {
      sessionStatus: { in: [SessionStatus.ongoing, SessionStatus.completed] },
    },
    data: {
      sessionStatus: SessionStatus.scheduled,
      startedAt: null,
      endedAt: null,
    },
  });
  console.log(`✅ Reset ${updatedSessions.count} sessions back to 'scheduled' status.`);

  // 5. Check remaining attendances
  const remaining = await prisma.attendance.count();
  console.log(`🎉 Total attendances in DB now: ${remaining} (All classes reset to 0).`);
}

main()
  .catch((e) => {
    console.error('❌ Error resetting attendances:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
