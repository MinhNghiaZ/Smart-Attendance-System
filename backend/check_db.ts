import { PrismaClient } from './src/generated/prisma/client';

import { PrismaPg } from '@prisma/adapter-pg';
import * as dotenv from 'dotenv';
dotenv.config();

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  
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
    const activeSessions = sessions.filter(s => s.sessionStatus === 'ongoing' || s.sessionStatus === 'scheduled');
    console.log("Active/Upcoming sessions:");
    for (const s of activeSessions) {
      console.log(`- Session ID: ${s.sessionId}`);
      console.log(`  Subject: ${s.schedule.section.subject.name}`);
      console.log(`  Lecturer Username: ${s.schedule.section.lecturer.username}`);
      console.log(`  Lecturer Email: ${s.schedule.section.lecturer.email}`);
      console.log(`  Status: ${s.sessionStatus}`);
      console.log(`  Time: ${s.schedule.startTime} - ${s.schedule.endTime}`);
    }
  }

  await prisma.$disconnect();
}

main().catch(console.error);
