import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as dotenv from 'dotenv';
dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const attendances = await prisma.attendance.findMany({
    where: {
      enrollment: {
        student: {
          username: 'studenttest2'
        }
      }
    },
    include: {
      enrollment: {
        include: {
          student: {
            select: { username: true, fullName: true }
          }
        }
      },
      session: true,
      attendanceDetails: true,
    }
  });

  console.log('Result for studenttest2:');
  console.log(JSON.stringify(attendances, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
