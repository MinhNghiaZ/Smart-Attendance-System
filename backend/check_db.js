const { PrismaClient } = require('./src/generated/prisma');

async function main() {
  const prisma = new PrismaClient();
  
  const sessions = await prisma.classSession.findMany({
    include: {
      schedule: {
        include: {
          section: {
            include: {
              lecturer: true,
              subject: true,
            }
          }
        }
      }
    }
  });

  console.log("Found", sessions.length, "sessions.");
  
  if (sessions.length > 0) {
    const activeSessions = sessions.filter(s => s.status === 'ongoing' || s.status === 'upcoming');
    console.log("Active/Upcoming sessions:");
    for (const s of activeSessions) {
      console.log(`- Session ID: ${s.sessionId}`);
      console.log(`  Subject: ${s.schedule.section.subject.name}`);
      console.log(`  Lecturer Username: ${s.schedule.section.lecturer.username}`);
      console.log(`  Lecturer Email: ${s.schedule.section.lecturer.email}`);
      console.log(`  Status: ${s.status}`);
      console.log(`  Time: ${s.startTime} - ${s.endTime}`);
    }
  }

  await prisma.$disconnect();
}

main().catch(console.error);
