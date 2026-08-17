import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Bắt đầu tạo dữ liệu test (studenttest -> studenttest10)...');
  
  // 1. Lấy role student & lecturer
  const studentRole = await prisma.role.findUnique({ where: { roleName: 'student' } });
  const lecturerRole = await prisma.role.findUnique({ where: { roleName: 'lecturer' } });
  
  if (!studentRole || !lecturerRole) {
    throw new Error('Không tìm thấy role student hoặc lecturer trong DB!');
  }

  const hashedPassword = await bcrypt.hash('SeedPass@2025', 10);

  // 2. Tạo hoặc lấy users (studenttest -> studenttest10)
  const studentUsernames = ['studenttest', 'studenttest1', 'studenttest2', 'studenttest3', 'studenttest4', 'studenttest5', 'studenttest6', 'studenttest7', 'studenttest8', 'studenttest9', 'studenttest10'];
  const students: any[] = [];
  
  for (const username of studentUsernames) {
    const user = await prisma.user.upsert({
      where: { username },
      update: {},
      create: {
        username,
        email: `${username}@student.edu.vn`,
        fullName: `Sinh Viên Test ${username.replace('studenttest', '')}`,
        password: hashedPassword,
        roleId: studentRole.roleId,
      },
    });
    
    // Đảm bảo có profile
    await prisma.studentProfile.upsert({
      where: { studentId: user.userId },
      update: {},
      create: { studentId: user.userId },
    });
    
    students.push(user);
    console.log(`✅ Đã tạo/lấy tài khoản: ${username}`);
  }

  // 3. Tạo một Lecturer test
  const lecturer = await prisma.user.upsert({
    where: { username: 'lecturertest' },
    update: {},
    create: {
      username: 'lecturertest',
      email: 'lecturertest@lecturer.edu.vn',
      fullName: 'Giảng Viên Test',
      password: hashedPassword,
      roleId: lecturerRole.roleId,
    },
  });

  // 4. Lấy hoặc tạo Môn học
  const subject = await prisma.subject.upsert({
    where: { code: 'TEST_ALL_DAY' },
    update: {},
    create: {
      code: 'TEST_ALL_DAY',
      name: 'Môn Test Toàn Thời Gian',
      credit: 3,
    },
  });

  // 5. Lấy một Semester đang active
  let semester = await prisma.semester.findFirst({ where: { isActive: true } });
  if (!semester) {
    semester = await prisma.semester.create({
      data: {
        semesterName: 'HK Test',
        semesterStartDate: new Date('2025-01-01'),
        semesterEndDate: new Date('2026-12-31'),
        isActive: true,
      },
    });
  }

  // 6. Lấy hoặc tạo Room Test với toạ độ mới
  const lng = 106.7357434;
  const lat = 11.0456204;
  await prisma.$executeRaw`
    INSERT INTO room (room_id, location, radius, room, building)
    SELECT
      uuidv7(),
      ST_SetSRID(ST_Point(${lng}::double precision, ${lat}::double precision), 4326)::geography,
      100::integer,
      'TEST-ROOM'::varchar,
      'TEST-BLD'::varchar
    WHERE NOT EXISTS (
      SELECT 1 FROM room WHERE room = 'TEST-ROOM' AND building = 'TEST-BLD'
    )
  `;
  await prisma.$executeRaw`
    UPDATE room 
    SET location = ST_SetSRID(ST_Point(${lng}::double precision, ${lat}::double precision), 4326)::geography
    WHERE room = 'TEST-ROOM' AND building = 'TEST-BLD'
  `;
  let room = await prisma.room.findFirst({ where: { room: 'TEST-ROOM', building: 'TEST-BLD' } });
  if (!room) {
    throw new Error('Không thể tạo phòng TEST-ROOM');
  }

  // 7. Tạo Class Section
  let section = await prisma.classSection.findFirst({
    where: { subjectId: subject.subjectId, lecturerId: lecturer.userId },
  });
  
  if (!section) {
    section = await prisma.classSection.create({
      data: {
        subjectId: subject.subjectId,
        semesterId: semester.semesterId,
        lecturerId: lecturer.userId,
      },
    });
  }

  // 8. Enroll học sinh vào Section
  for (const student of students) {
    const existingEnrollment = await prisma.enrollment.findFirst({
      where: { studentId: student.userId, sectionId: section.sectionId },
    });
    
    if (!existingEnrollment) {
      await prisma.enrollment.create({
        data: {
          studentId: student.userId,
          sectionId: section.sectionId,
        },
      });
      console.log(`✅ Đã enroll ${student.username} vào môn ${subject.name}`);
    }
  }

  // 9. Tạo Schedule toàn thời gian cho HÔM NAY
  const today = new Date();
  const dayOfWeekMap = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayEnum = dayOfWeekMap[today.getDay()] as any; // Prisma DayOfWeek enum

  // Set startTime: 00:00:00, endTime: 23:59:59 (theo chuẩn Postgres TIME, Prisma dùng DateTime và bỏ qua ngày)
  const startTime = new Date('1970-01-01T00:00:00Z');
  const endTime = new Date('1970-01-01T23:59:59Z');

  // Lấy hoặc tạo schedule cho section này hôm nay
  let schedule = await prisma.sectionSchedule.findFirst({
    where: {
      sectionId: section.sectionId,
      dayOfWeek: todayEnum,
    },
  });

  if (!schedule) {
    schedule = await prisma.sectionSchedule.create({
      data: {
        sectionId: section.sectionId,
        roomId: room.roomId,
        dayOfWeek: todayEnum,
        startTime,
        endTime,
        startDate: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7), // 1 tuần trước
        endDate: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7),   // 1 tuần sau
      },
    });
  } else {
    // Update lại giờ và phòng để chắc chắn
    await prisma.sectionSchedule.update({
      where: { scheduleId: schedule.scheduleId },
      data: { startTime, endTime, roomId: room.roomId },
    });
  }

  // 10. Tạo Class Session cho HÔM NAY (nếu chưa có)
  const sessionDate = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
  
  let classSession = await prisma.classSession.findFirst({
    where: {
      scheduleId: schedule.scheduleId,
      sessionDate: sessionDate,
    },
  });

  if (!classSession) {
    await prisma.classSession.create({
      data: {
        scheduleId: schedule.scheduleId,
        sessionDate: sessionDate,
        sessionStatus: 'scheduled',
      },
    });
    console.log(`✅ Đã tạo buổi học toàn thời gian cho HÔM NAY!`);
  } else {
    console.log(`✅ Buổi học toàn thời gian cho hôm nay đã tồn tại.`);
  }

  console.log('🎉 Hoàn tất seed dữ liệu test!');
  console.log('👉 Tài khoản test: studenttest -> studenttest10 / SeedPass@2025');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
