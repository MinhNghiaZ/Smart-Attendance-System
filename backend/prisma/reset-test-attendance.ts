import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, SessionStatus } from '../src/generated/prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🔄 Resetting attendance records for TEST999...');

  // 1. Find all class sections for TEST999
  const sections = await prisma.classSection.findMany({
    where: { subject: { code: 'TEST999' } },
    select: { sectionId: true },
  });
  const sectionIds = sections.map((s) => s.sectionId);

  // 2. Find all sessions for TEST999
  const sessions = await prisma.classSession.findMany({
    where: { schedule: { sectionId: { in: sectionIds } } },
    select: { sessionId: true },
  });
  const sessionIds = sessions.map((s) => s.sessionId);

  // 3. Delete attendance records for these sessions
  const deletedAttendances = await prisma.attendance.deleteMany({
    where: { sessionId: { in: sessionIds } },
  });
  console.log(`🗑️ Deleted ${deletedAttendances.count} attendance records for TEST999.`);

  // 4. Ensure today's session is reset to scheduled status
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayEnd = new Date(todayStart.getTime() + 86_400_000);

  const updatedSessions = await prisma.classSession.updateMany({
    where: {
      sessionId: { in: sessionIds },
      sessionDate: { gte: todayStart, lt: todayEnd },
    },
    data: {
      sessionStatus: SessionStatus.scheduled,
      startedAt: null,
      endedAt: null,
      networkValidationEnabled: true,
      gpsValidationEnabled: true,
      faceValidationEnabled: true,
    },
  });
  console.log(`✅ Reset ${updatedSessions.count} today session(s) to 'scheduled' state.`);

  // 5. Verify stats
  const totalEnrolled = await prisma.enrollment.count({
    where: { sectionId: { in: sectionIds } },
  });
  const presentCount = await prisma.attendance.count({
    where: { sessionId: { in: sessionIds }, status: { in: ['present', 'late'] } },
  });

  console.log(`🎉 Reset Complete! Dashboard Class Size: ${presentCount}/${totalEnrolled} (Ready for fresh testing).`);
}

main()
  .catch((e) => console.error('❌ Error resetting:', e))
  .finally(async () => {
    await prisma.$disconnect();
  });
