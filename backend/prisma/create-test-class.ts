import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  PrismaClient,
  DayOfWeek,
  SessionStatus,
} from '../src/generated/prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

function toTime(hour: number, minute: number): Date {
  const d = new Date(Date.UTC(1970, 0, 1, hour, minute, 0, 0));
  return d;
}

function toDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

async function main() {
  console.log('🚀 Creating Special 24/7 Test Class & Sessions...');

  // 1. Subject TEST999
  const testSubject = await prisma.subject.upsert({
    where: { code: 'TEST999' },
    update: {
      name: 'Lớp Kiểm Thử Điểm Danh 24/7',
      credit: 3,
      isActive: true,
      description: 'Lớp học đặc biệt phục vụ test điểm danh tự do bất kỳ lúc nào.',
    },
    create: {
      code: 'TEST999',
      name: 'Lớp Kiểm Thử Điểm Danh 24/7',
      credit: 3,
      isActive: true,
      description: 'Lớp học đặc biệt phục vụ test điểm danh tự do bất kỳ lúc nào.',
    },
  });
  console.log('✅ Subject:', testSubject.code, '-', testSubject.name);

  // 2. Active Semester
  let semester = await prisma.semester.findFirst({
    where: { isActive: true },
  });
  if (!semester) {
    semester = await prisma.semester.create({
      data: {
        semesterName: 'HK2-2025-2026',
        semesterStartDate: toDate(2026, 1, 1),
        semesterEndDate: toDate(2026, 12, 31),
        isActive: true,
        code: 'HK2-2025-2026',
      },
    });
  }
  console.log('✅ Semester:', semester.semesterName);

  // 3. Lecturer
  let lecturer = await prisma.user.findFirst({
    where: { role: { roleName: 'lecturer' } },
  });
  if (!lecturer) {
    lecturer = await prisma.user.findFirst({
      where: { role: { roleName: 'admin' } },
    });
  }
  if (!lecturer) throw new Error('No lecturer or admin user found');
  console.log('✅ Lecturer:', lecturer.username, `(${lecturer.fullName})`);

  // 4. Room B4-101 (coords 37.401604, -122.036713)
  const room = await prisma.room.findFirst({
    where: { room: 'B4-101' },
  });
  if (!room) throw new Error('Room B4-101 not found');
  console.log('✅ Room:', room.room, `(${room.building}) - radius: ${room.radius}m`);

  // 5. Class Section
  let section = await prisma.classSection.findFirst({
    where: {
      subjectId: testSubject.subjectId,
      semesterId: semester.semesterId,
    },
  });
  if (!section) {
    section = await prisma.classSection.create({
      data: {
        subjectId: testSubject.subjectId,
        semesterId: semester.semesterId,
        lecturerId: lecturer.userId,
      },
    });
  }
  console.log('✅ Class Section ID:', section.sectionId);

  // 6. Enroll ALL student users
  const students = await prisma.user.findMany({
    where: { role: { roleName: 'student' } },
  });
  console.log(`📋 Enrolling ${students.length} students into TEST999...`);
  for (const student of students) {
    await prisma.enrollment.upsert({
      where: {
        studentId_sectionId: {
          studentId: student.userId,
          sectionId: section.sectionId,
        },
      },
      update: {},
      create: {
        studentId: student.userId,
        sectionId: section.sectionId,
      },
    });
  }
  console.log('✅ All students enrolled.');

  // 7. Section Schedules (All 7 days of week, 00:00 - 23:59)
  const days = [
    DayOfWeek.Monday,
    DayOfWeek.Tuesday,
    DayOfWeek.Wednesday,
    DayOfWeek.Thursday,
    DayOfWeek.Friday,
    DayOfWeek.Saturday,
    DayOfWeek.Sunday,
  ];

  const schedStart = toDate(2026, 1, 1);
  const schedEnd = toDate(2026, 12, 31);
  const startTime = toTime(0, 0); // 00:00 UTC
  const endTime = toTime(23, 59);  // 23:59 UTC

  const schedules: any[] = [];
  for (const dayOfWeek of days) {
    let sched = await prisma.sectionSchedule.findFirst({
      where: {
        sectionId: section.sectionId,
        dayOfWeek,
      },
    });
    if (!sched) {
      sched = await prisma.sectionSchedule.create({
        data: {
          sectionId: section.sectionId,
          roomId: room.roomId,
          dayOfWeek,
          startTime,
          endTime,
          startDate: schedStart,
          endDate: schedEnd,
        },
      });
    }
    schedules.push(sched);
  }
  console.log(`✅ Created 7 daily schedules (00:00 - 23:59, Mon-Sun).`);

  // 8. Generate Class Sessions for 120 days around today
  console.log('📅 Generating daily test sessions...');
  const now = new Date();
  
  const startDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const endDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 90);

  const dayOfWeekMap: Record<number, DayOfWeek> = {
    0: DayOfWeek.Sunday,
    1: DayOfWeek.Monday,
    2: DayOfWeek.Tuesday,
    3: DayOfWeek.Wednesday,
    4: DayOfWeek.Thursday,
    5: DayOfWeek.Friday,
    6: DayOfWeek.Saturday,
  };

  let sessionCount = 0;
  for (let d = new Date(startDay); d <= endDay; d.setDate(d.getDate() + 1)) {
    const sessionDate = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0));
    const dayOfWeek = dayOfWeekMap[d.getDay()];
    const matchingSched = schedules.find((s) => s.dayOfWeek === dayOfWeek) || schedules[0];

    await prisma.classSession.upsert({
      where: {
        scheduleId_sessionDate: {
          scheduleId: matchingSched.scheduleId,
          sessionDate,
        },
      },
      update: {
        sessionStatus: SessionStatus.scheduled,
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
      },
      create: {
        scheduleId: matchingSched.scheduleId,
        sessionDate,
        sessionStatus: SessionStatus.scheduled,
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
      },
    });
    sessionCount++;
  }

  console.log(`🎉 Success! Generated ${sessionCount} test sessions. Today's test session is READY.`);
}

main()
  .catch((e) => {
    console.error('❌ Error creating test class:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
