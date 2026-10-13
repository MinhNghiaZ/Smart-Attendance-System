// =============================================================================
// Smart Attendance System — Database Seed Script
// Prisma 7 / PostgreSQL 18 + PostGIS + pgvector
//
// Execution:  npx prisma db seed
// Direct run: npx tsx prisma/seed.ts
//
// Idempotency strategy:
//  - Models with @unique or @@unique → upsert()
//  - Models without a natural unique key → findFirst() + create()
//  - Room / AttendanceDetail (NOT NULL geography) → $executeRaw WHERE NOT EXISTS
//  - AuditLog (append-only) → createMany() guarded by count check
//
// Default password for ALL seeded accounts: SeedPass@2025
// =============================================================================

import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  AttendanceStatus,
  CheckInMethod,
  DayOfWeek,
  DisputeStatus,
  PrismaClient,
  RecognitionResult,
  SessionStatus,
} from '../src/generated/prisma/client';
import bcrypt from 'bcrypt';

// -----------------------------------------------------------------------------
// PrismaClient — driver adapter is mandatory in Prisma 7
// Mirrors the pattern in src/database/prisma.service.ts exactly
// -----------------------------------------------------------------------------
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Postgres-compatible Date for @db.Date fields (UTC midnight). */
const toDate = (year: number, month: number, day: number): Date =>
  new Date(Date.UTC(year, month - 1, day));

/** Postgres-compatible Date for @db.Time() fields (date portion ignored). */
const toTime = (hh: number, mm: number): Date =>
  new Date(Date.UTC(1970, 0, 1, hh, mm, 0, 0));

/**
 * findFirst + create — used for models without a stable natural unique key.
 * Acts as an idempotent "upsert" scoped to the provided where clause.
 */
async function findOrCreate<T>(
  findFn: () => Promise<T | null>,
  createFn: () => Promise<T>,
): Promise<T> {
  const found = await findFn();
  if (found) return found;
  return createFn();
}

// =============================================================================
// MAIN
// =============================================================================

async function main(): Promise<void> {
  console.log('🔐 Hashing seed password...');
  const hashedPassword = await bcrypt.hash('SeedPass@2025', 10);

  // ──────────────────────────────────────────────────────────────────────────
  // 1. ROLES (upsert by unique roleName)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n🏷️  [1/17] Roles...');
  const [roleAdmin, roleLecturer, roleStudent] = await Promise.all([
    prisma.role.upsert({
      where: { roleName: 'admin' },
      update: {},
      create: { roleName: 'admin' },
    }),
    prisma.role.upsert({
      where: { roleName: 'lecturer' },
      update: {},
      create: { roleName: 'lecturer' },
    }),
    prisma.role.upsert({
      where: { roleName: 'student' },
      update: {},
      create: { roleName: 'student' },
    }),
  ]);

  // ──────────────────────────────────────────────────────────────────────────
  // 2. USERS (upsert by unique username)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('👤 [2/17] Users...');

  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: { email: 'admin@eiu.edu.vn' },
    create: {
      roleId: roleAdmin.roleId,
      username: 'admin',
      fullName: 'System Administrator',
      email: 'admin@eiu.edu.vn',
      password: hashedPassword,
      isActive: true,
    },
  });

  const [lecNguyen, lecTran, lecLe] = await Promise.all([
    prisma.user.upsert({
      where: { username: 'lec_nguyen' },
      update: { email: 'an.nguyen@eiu.edu.vn', fullName: 'Nguyễn Văn An' },
      create: {
        roleId: roleLecturer.roleId,
        username: 'lec_nguyen',
        fullName: 'Nguyễn Văn An',
        email: 'an.nguyen@eiu.edu.vn',
        password: hashedPassword,
        isActive: true,
      },
    }),
    prisma.user.upsert({
      where: { username: 'lec_tran' },
      update: { email: 'bich.tran@eiu.edu.vn', fullName: 'Trần Thị Bích' },
      create: {
        roleId: roleLecturer.roleId,
        username: 'lec_tran',
        fullName: 'Trần Thị Bích',
        email: 'bich.tran@eiu.edu.vn',
        password: hashedPassword,
        isActive: true,
      },
    }),
    prisma.user.upsert({
      where: { username: 'lec_le' },
      update: { email: 'duc.le@eiu.edu.vn', fullName: 'Lê Minh Đức' },
      create: {
        roleId: roleLecturer.roleId,
        username: 'lec_le',
        fullName: 'Lê Minh Đức',
        email: 'duc.le@eiu.edu.vn',
        password: hashedPassword,
        isActive: true,
      },
    }),
  ]);

  const studentDefs = [
    { username: 'stu_2211001', fullName: 'Phạm Văn Hùng',  email: 'hung.pham@student.eiu.edu.vn' },
    { username: 'stu_2211002', fullName: 'Nguyễn Thị Lan', email: 'lan.nguyen@student.eiu.edu.vn' },
    { username: 'stu_2211003', fullName: 'Trần Văn Minh',  email: 'minh.tran@student.eiu.edu.vn' },
    { username: 'stu_2211004', fullName: 'Lê Thị Nga',     email: 'nga.le@student.eiu.edu.vn' },
    { username: 'stu_2211005', fullName: 'Võ Văn Phúc',    email: 'phuc.vo@student.eiu.edu.vn' },
    { username: 'stu_2211006', fullName: 'Đặng Thị Quỳnh', email: 'quynh.dang@student.eiu.edu.vn' },
    { username: 'stu_2211007', fullName: 'Bùi Văn Sơn',    email: 'son.bui@student.eiu.edu.vn' },
    { username: 'stu_2211008', fullName: 'Hoàng Thị Tú',   email: 'tu.hoang@student.eiu.edu.vn' },
    { username: 'stu_minhnghia', fullName: 'Minh Nghĩa',   email: 'nghia.tran@student.eiu.edu.vn' },
  ];

  const studentUsers = await Promise.all(
    studentDefs.map((s) =>
      prisma.user.upsert({
        where: { username: s.username },
        update: { email: s.email, fullName: s.fullName },
        create: {
          roleId: roleStudent.roleId,
          username: s.username,
          fullName: s.fullName,
          email: s.email,
          password: hashedPassword,
          isActive: true,
        },
      }),
    ),
  );

  // ──────────────────────────────────────────────────────────────────────────
  // 3. LECTURER PROFILES (upsert by @id = lecturerId)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('🎓 [3/17] Lecturer profiles...');
  await Promise.all([
    prisma.lecturerProfile.upsert({
      where: { lecturerId: lecNguyen.userId },
      update: {},
      create: { lecturerId: lecNguyen.userId, department: 'Department of Computer Science' },
    }),
    prisma.lecturerProfile.upsert({
      where: { lecturerId: lecTran.userId },
      update: {},
      create: { lecturerId: lecTran.userId, department: 'Department of Computer Science' },
    }),
    prisma.lecturerProfile.upsert({
      where: { lecturerId: lecLe.userId },
      update: {},
      create: { lecturerId: lecLe.userId, department: 'Department of Mathematics' },
    }),
  ]);

  // ──────────────────────────────────────────────────────────────────────────
  // 4. STUDENT PROFILES (upsert by @id = studentId)
  //    face_embedding is nullable — Prisma silently omits it.
  //    The AI inference pipeline populates embeddings after face enrollment.
  // ──────────────────────────────────────────────────────────────────────────
  console.log('👩‍🎓 [4/17] Student profiles...');
  await Promise.all(
    studentUsers.map((u) =>
      prisma.studentProfile.upsert({
        where: { studentId: u.userId },
        update: {},
        create: { studentId: u.userId },
      }),
    ),
  );

  // ──────────────────────────────────────────────────────────────────────────
  // 5. SEMESTERS (no unique constraint on semesterName — findOrCreate by name)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('📅 [5/17] Semesters...');
  const semHK1 = await findOrCreate(
    () => prisma.semester.findFirst({ where: { semesterName: 'HK1-2025-2026' } }),
    () =>
      prisma.semester.create({
        data: {
          semesterName: 'HK1-2025-2026',
          semesterStartDate: toDate(2025, 9, 1),
          semesterEndDate: toDate(2026, 1, 15),
          isActive: false,
        },
      }),
  );

  const semHK2 = await findOrCreate(
    () => prisma.semester.findFirst({ where: { semesterName: 'HK2-2025-2026' } }),
    () =>
      prisma.semester.create({
        data: {
          semesterName: 'HK2-2025-2026',
          semesterStartDate: toDate(2026, 10, 5),
          semesterEndDate: toDate(2027, 1, 31),
          isActive: true,
        },
      }),
  );

  void semHK1; // referenced in audit log data; unused by other tables

  // ──────────────────────────────────────────────────────────────────────────
  // 6. SUBJECTS (upsert by unique code)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('📚 [6/17] Subjects...');
  const [subCS101, subCS201, subCS301, subCS401, subCS501, subMATH101] = await Promise.all([
    prisma.subject.upsert({ where: { code: 'CS101' }, update: {}, create: { name: 'Introduction to Programming',    code: 'CS101',   credit: 3 } }),
    prisma.subject.upsert({ where: { code: 'CS201' }, update: {}, create: { name: 'Data Structures and Algorithms', code: 'CS201',   credit: 3 } }),
    prisma.subject.upsert({ where: { code: 'CS301' }, update: {}, create: { name: 'Database Systems',               code: 'CS301',   credit: 3 } }),
    prisma.subject.upsert({ where: { code: 'CS401' }, update: {}, create: { name: 'Computer Networks',              code: 'CS401',   credit: 3 } }),
    prisma.subject.upsert({ where: { code: 'CS501' }, update: {}, create: { name: 'Software Engineering',           code: 'CS501',   credit: 3 } }),
    prisma.subject.upsert({ where: { code: 'MATH101' }, update: {}, create: { name: 'Calculus',                     code: 'MATH101', credit: 3 } }),
  ]);

  // ──────────────────────────────────────────────────────────────────────────
  // 7. ROOMS — $executeRaw required: location is NOT NULL geography(Point,4326)
  //    prisma.room.create() WILL FAIL. See Phase 1 Walkthrough.
  //
  //    GPS: EIU campus, 268 Lý Thường Kiệt, Ward 14, District 10, HCMC
  //    (~10.772°N, 106.658°E)
  //
  //    Idempotency: WHERE NOT EXISTS (building, room) composite check.
  // ──────────────────────────────────────────────────────────────────────────
  console.log('🏫 [7/17] Rooms ($executeRaw)...');

  const roomDefs = [
    { building: 'B4',  room: 'B4-101',  lat: 37.401604, lng: -122.036713, radius: 50 },
    { building: 'B4',  room: 'B4-201',  lat: 37.401604, lng: -122.036713, radius: 50 },
    { building: 'A3',  room: 'A3-101',  lat: 37.401604, lng: -122.036713, radius: 50 },
    { building: 'LAB', room: 'LAB-CS1', lat: 37.401604, lng: -122.036713, radius: 30 },
  ] as const;

  for (const r of roomDefs) {
    await prisma.$executeRaw`
      INSERT INTO room (room_id, location, radius, room, building)
      SELECT
        uuidv7(),
        ST_SetSRID(
          ST_Point(${r.lng}::double precision, ${r.lat}::double precision),
          4326
        )::geography,
        ${r.radius}::integer,
        ${r.room}::varchar,
        ${r.building}::varchar
      WHERE NOT EXISTS (
        SELECT 1 FROM room WHERE room = ${r.room} AND building = ${r.building}
      )
    `;
  }

  // Fetch room IDs (needed by SectionSchedule)
  const [roomB4101, roomB4201, roomA3101, roomLabCS1] = await Promise.all([
    prisma.room.findFirstOrThrow({ where: { room: 'B4-101' } }),
    prisma.room.findFirstOrThrow({ where: { room: 'B4-201' } }),
    prisma.room.findFirstOrThrow({ where: { room: 'A3-101' } }),
    prisma.room.findFirstOrThrow({ where: { room: 'LAB-CS1' } }),
  ]);

  // ──────────────────────────────────────────────────────────────────────────
  // 8. ALLOWED NETWORKS (upsert by unique ipAddress)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('🌐 [8/17] Allowed networks...');
  await Promise.all([
    prisma.allowedNetwork.upsert({
      where: { ipAddress: '172.16.0.0/12' },
      update: {},
      create: { networkName: 'Campus-LAN-A', ipAddress: '172.16.0.0/12' },
    }),
    prisma.allowedNetwork.upsert({
      where: { ipAddress: '10.10.0.0/16' },
      update: {},
      create: { networkName: 'Campus-LAN-B', ipAddress: '10.10.0.0/16' },
    }),
    prisma.allowedNetwork.upsert({
      where: { ipAddress: '125.235.232.117/32' },
      update: {},
      create: {
        networkName: 'Client-Test-IP',
        ipAddress: '125.235.232.117/32',
        description: 'Testing client IP for attendance check-in',
      },
    }),
    prisma.allowedNetwork.upsert({
      where: { ipAddress: '127.0.0.1/32' },
      update: {},
      create: { networkName: 'Localhost-IPv4', ipAddress: '127.0.0.1/32', description: 'Local loopback test' },
    }),
    prisma.allowedNetwork.upsert({
      where: { ipAddress: '127.0.0.0/8' },
      update: {},
      create: { networkName: 'Localhost-Subnet', ipAddress: '127.0.0.0/8', description: 'Local loopback subnet' },
    }),
    prisma.allowedNetwork.upsert({
      where: { ipAddress: '::1/128' },
      update: {},
      create: { networkName: 'Localhost-IPv6', ipAddress: '::1/128', description: 'IPv6 loopback test' },
    }),
    prisma.allowedNetwork.upsert({
      where: { ipAddress: '10.0.2.0/24' },
      update: {},
      create: { networkName: 'Android-Emulator-LAN', ipAddress: '10.0.2.0/24', description: 'Android Emulator subnet' },
    }),
  ]);

  // ──────────────────────────────────────────────────────────────────────────
  // 9. CLASS SECTIONS (no unique constraint — findOrCreate by subject+semester+lecturer)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('📋 [9/17] Class sections...');

  const upsertSection = (subjectId: string, semesterId: string, lecturerId: string) =>
    findOrCreate(
      () => prisma.classSection.findFirst({ where: { subjectId, semesterId, lecturerId } }),
      () => prisma.classSection.create({ data: { subjectId, semesterId, lecturerId } }),
    );

  const [secCS101, secCS201, secCS301, secCS401, secCS501, secMATH101] = await Promise.all([
    upsertSection(subCS101.subjectId, semHK2.semesterId, lecNguyen.userId),
    upsertSection(subCS201.subjectId, semHK2.semesterId, lecTran.userId),
    upsertSection(subCS301.subjectId, semHK2.semesterId, lecLe.userId),
    upsertSection(subCS401.subjectId, semHK2.semesterId, lecNguyen.userId),
    upsertSection(subCS501.subjectId, semHK2.semesterId, lecTran.userId),
    upsertSection(subMATH101.subjectId, semHK2.semesterId, lecLe.userId),
  ]);

  // ──────────────────────────────────────────────────────────────────────────
  // 10. SECTION SCHEDULES (no unique constraint — findOrCreate by section+day)
  //     Time zone: Vietnam (UTC+7). Stored as UTC in TIME column.
  //     07:30 ICT = 00:30 UTC | 09:30 ICT = 02:30 UTC | 13:00 ICT = 06:00 UTC
  // ──────────────────────────────────────────────────────────────────────────
  console.log('🕐 [10/17] Section schedules...');

  const SEM_START = toDate(2026, 10, 5);
  const SEM_END   = toDate(2027, 1, 31);

  const scheduleDefs = [
    { sectionId: secCS101.sectionId,   roomId: roomB4101.roomId,  dayOfWeek: DayOfWeek.Monday,    startTime: toTime(7, 30),  endTime: toTime(9, 30) },
    { sectionId: secCS201.sectionId,   roomId: roomB4201.roomId,  dayOfWeek: DayOfWeek.Tuesday,   startTime: toTime(9, 30),  endTime: toTime(11, 30) },
    { sectionId: secCS301.sectionId,   roomId: roomA3101.roomId,  dayOfWeek: DayOfWeek.Wednesday, startTime: toTime(13, 0),  endTime: toTime(15, 0) },
    { sectionId: secCS401.sectionId,   roomId: roomB4101.roomId,  dayOfWeek: DayOfWeek.Thursday,  startTime: toTime(7, 30),  endTime: toTime(9, 30) },
    { sectionId: secCS501.sectionId,   roomId: roomLabCS1.roomId, dayOfWeek: DayOfWeek.Friday,    startTime: toTime(9, 30),  endTime: toTime(11, 30) },
    { sectionId: secMATH101.sectionId, roomId: roomA3101.roomId,  dayOfWeek: DayOfWeek.Monday,    startTime: toTime(13, 0),  endTime: toTime(15, 0) },
  ];

  const [schedCS101, schedCS201, schedCS301, schedCS401, schedCS501, schedMATH101] =
    await Promise.all(
      scheduleDefs.map((def) =>
        findOrCreate(
          () => prisma.sectionSchedule.findFirst({ where: { sectionId: def.sectionId, dayOfWeek: def.dayOfWeek } }),
          () => prisma.sectionSchedule.create({ data: { ...def, startDate: SEM_START, endDate: SEM_END } }),
        ),
      ),
    );

  // ──────────────────────────────────────────────────────────────────────────
  // 11. ENROLLMENTS (upsert by @@unique [studentId, sectionId])
  //     Students 1–4 → CS101, CS201, CS301
  //     Students 5–8 → CS401, CS501, MATH101
  // ──────────────────────────────────────────────────────────────────────────
  console.log('📝 [11/17] Enrollments...');

  const enrollmentPairs: { studentId: string; sectionId: string }[] = [];
  const groupA = [secCS101.sectionId, secCS201.sectionId, secCS301.sectionId];
  const groupB = [secCS401.sectionId, secCS501.sectionId, secMATH101.sectionId];

  for (let i = 0; i < 4; i++) {
    for (const sectionId of groupA) {
      enrollmentPairs.push({ studentId: studentUsers[i].userId, sectionId });
    }
  }
  for (let i = 4; i < 8; i++) {
    for (const sectionId of groupB) {
      enrollmentPairs.push({ studentId: studentUsers[i].userId, sectionId });
    }
  }

  const enrollments = await Promise.all(
    enrollmentPairs.map((pair) =>
      prisma.enrollment.upsert({
        where: { studentId_sectionId: pair },
        update: {},
        create: pair,
      }),
    ),
  );

  // Build lookup: "studentId_sectionId" → enrollmentId
  const enrollmentLookup = new Map(
    enrollments.map((e) => [`${e.studentId}_${e.sectionId}`, e.enrollmentId]),
  );

  // ──────────────────────────────────────────────────────────────────────────
  // 12. CLASS SESSIONS (upsert by @@unique [scheduleId, sessionDate])
  //     2 sessions per section (Week 1: 2026-10-05..09, Week 2: 2026-10-12..16)
  //     startedAt / endedAt stored in UTC (Vietnam = UTC+7)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('🎯 [12/17] Class sessions...');

  const sessionDefs = [
    // CS101 — Monday 07:30–09:30 ICT (00:30–02:30 UTC)
    { scheduleId: schedCS101.scheduleId, sessionDate: toDate(2026, 10, 5),  startedAt: new Date('2026-10-05T00:35:00Z'), endedAt: new Date('2026-10-05T02:31:00Z') },
    { scheduleId: schedCS101.scheduleId, sessionDate: toDate(2026, 10, 12), startedAt: new Date('2026-10-12T00:32:00Z'), endedAt: new Date('2026-10-12T02:33:00Z') },
    // CS201 — Tuesday 09:30–11:30 ICT (02:30–04:30 UTC)
    { scheduleId: schedCS201.scheduleId, sessionDate: toDate(2026, 10, 6),  startedAt: new Date('2026-10-06T02:31:00Z'), endedAt: new Date('2026-10-06T04:30:00Z') },
    { scheduleId: schedCS201.scheduleId, sessionDate: toDate(2026, 10, 13), startedAt: new Date('2026-10-13T02:33:00Z'), endedAt: new Date('2026-10-13T04:32:00Z') },
    // CS301 — Wednesday 13:00–15:00 ICT (06:00–08:00 UTC)
    { scheduleId: schedCS301.scheduleId, sessionDate: toDate(2026, 10, 7),  startedAt: new Date('2026-10-07T06:01:00Z'), endedAt: new Date('2026-10-07T08:00:00Z') },
    { scheduleId: schedCS301.scheduleId, sessionDate: toDate(2026, 10, 14), startedAt: new Date('2026-10-14T06:02:00Z'), endedAt: new Date('2026-10-14T08:01:00Z') },
    // CS401 — Thursday 07:30–09:30 ICT (00:30–02:30 UTC)
    { scheduleId: schedCS401.scheduleId, sessionDate: toDate(2026, 10, 8),  startedAt: new Date('2026-10-08T00:30:00Z'), endedAt: new Date('2026-10-08T02:31:00Z') },
    { scheduleId: schedCS401.scheduleId, sessionDate: toDate(2026, 10, 15), startedAt: new Date('2026-10-15T00:31:00Z'), endedAt: new Date('2026-10-15T02:30:00Z') },
    // CS501 — Friday 09:30–11:30 ICT (02:30–04:30 UTC)
    { scheduleId: schedCS501.scheduleId, sessionDate: toDate(2026, 10, 9),  startedAt: new Date('2026-10-09T02:32:00Z'), endedAt: new Date('2026-10-09T04:30:00Z') },
    { scheduleId: schedCS501.scheduleId, sessionDate: toDate(2026, 10, 16), startedAt: new Date('2026-10-16T02:30:00Z'), endedAt: new Date('2026-10-16T04:31:00Z') },
    // MATH101 — Monday 13:00–15:00 ICT (06:00–08:00 UTC)
    { scheduleId: schedMATH101.scheduleId, sessionDate: toDate(2026, 10, 5),  startedAt: new Date('2026-10-05T06:00:00Z'), endedAt: new Date('2026-10-05T07:59:00Z') },
    { scheduleId: schedMATH101.scheduleId, sessionDate: toDate(2026, 10, 12), startedAt: new Date('2026-10-12T06:01:00Z'), endedAt: new Date('2026-10-12T08:00:00Z') },
  ];

  const classSessions = await Promise.all(
    sessionDefs.map((def) =>
      prisma.classSession.upsert({
        where: { scheduleId_sessionDate: { scheduleId: def.scheduleId, sessionDate: def.sessionDate } },
        update: {
          startedAt: def.startedAt,
          endedAt: def.endedAt,
          sessionStatus: SessionStatus.completed,
        },
        create: {
          ...def,
          sessionStatus: SessionStatus.completed,
          networkValidationEnabled: true,
          gpsValidationEnabled: true,
          faceValidationEnabled: true,
        },
      }),
    ),
  );

  // ──────────────────────────────────────────────────────────────────────────
  // 13. ATTENDANCES (upsert by @@unique [enrollmentId, sessionId])
  //
  //     Status pattern cycles across students × sessions in a section:
  //       0 → present  |  1 → present  |  2 → late  |  3 → absent
  //
  //     Sections 0–2 (CS101, CS201, CS301) → students 0–3 (indices)
  //     Sections 3–5 (CS401, CS501, MATH101) → students 4–7
  // ──────────────────────────────────────────────────────────────────────────
  console.log('✅ [13/17] Attendances...');

  // Map section index → [sessionA, sessionB]
  const sectionSessions = [
    [classSessions[0],  classSessions[1]],  // CS101
    [classSessions[2],  classSessions[3]],  // CS201
    [classSessions[4],  classSessions[5]],  // CS301
    [classSessions[6],  classSessions[7]],  // CS401
    [classSessions[8],  classSessions[9]],  // CS501
    [classSessions[10], classSessions[11]], // MATH101
  ];

  const sectionIds = [
    secCS101.sectionId,
    secCS201.sectionId,
    secCS301.sectionId,
    secCS401.sectionId,
    secCS501.sectionId,
    secMATH101.sectionId,
  ];

  const statusCycle: AttendanceStatus[] = [
    AttendanceStatus.present,
    AttendanceStatus.present,
    AttendanceStatus.late,
    AttendanceStatus.absent,
  ];

  let cycleIndex = 0;

  const attendanceCreateData: {
    enrollmentId: string;
    sessionId: string;
    status: AttendanceStatus;
    checkedInAt: Date | null;
    checkInMethod: CheckInMethod | null;
    note: string | null;
  }[] = [];

  for (let groupIdx = 0; groupIdx < sectionSessions.length; groupIdx++) {
    const sessions = sectionSessions[groupIdx];
    const sectionId = sectionIds[groupIdx];
    const studentSlice = groupIdx < 3 ? studentUsers.slice(0, 4) : studentUsers.slice(4, 8);

    for (const student of studentSlice) {
      const enrollmentId = enrollmentLookup.get(`${student.userId}_${sectionId}`)!;

      for (const session of sessions) {
        const status = statusCycle[cycleIndex % statusCycle.length];
        cycleIndex++;

        const isPresent = status === AttendanceStatus.present;
        const isLate    = status === AttendanceStatus.late;
        const sessionStart = session.startedAt ?? session.sessionDate ?? new Date();
        // Present = checked in 5 min after start; Late = 18 min after start (past the 15-min threshold)
        const checkedInAt =
          isPresent || isLate
            ? new Date(sessionStart.getTime() + (isLate ? 18 : 5) * 60_000)
            : null;

        attendanceCreateData.push({
          enrollmentId,
          sessionId: session.sessionId,
          status,
          checkedInAt,
          checkInMethod: isPresent || isLate ? CheckInMethod.SELF_CHECKIN : null,
          note: status === AttendanceStatus.absent ? 'No check-in recorded for this session.' : null,
        });
      }
    }
  }

  const seededAttendances = await Promise.all(
    attendanceCreateData.map((rec) =>
      prisma.attendance.upsert({
        where: { enrollmentId_sessionId: { enrollmentId: rec.enrollmentId, sessionId: rec.sessionId } },
        update: {},
        create: rec,
      }),
    ),
  );

  // ──────────────────────────────────────────────────────────────────────────
  // 14. ATTENDANCE DETAILS — $executeRaw required: student_location is NOT NULL
  //     geography(Point,4326). prisma.attendanceDetail.create() WILL FAIL.
  //
  //     Scope: present/late records from the first CS101 session only.
  //     GPS coords: EIU campus with a tiny ±1 m per-student jitter.
  //     Idempotency: WHERE NOT EXISTS on attendance_id.
  // ──────────────────────────────────────────────────────────────────────────
  console.log('📸 [14/17] Attendance details ($executeRaw)...');

  const detailTargets = seededAttendances.filter(
    (a) =>
      (a.status === AttendanceStatus.present || a.status === AttendanceStatus.late) &&
      a.sessionId === classSessions[0].sessionId, // first CS101 session only
  );

  const BASE_LAT = 10.77210;
  const BASE_LNG = 106.65780;

  // Deterministic per-student offsets (~0–5 m) — no Math.random for repeatability
  const coordOffsets = [
    { dLat: 0.00003,  dLng: 0.00002  },
    { dLat: -0.00002, dLng: 0.00004  },
    { dLat: 0.00001,  dLng: -0.00003 },
    { dLat: -0.00004, dLng: 0.00001  },
  ];

  const sampleIPs = ['172.16.10.11', '172.16.10.25', '172.16.10.37', '172.16.10.44'];

  for (let i = 0; i < detailTargets.length; i++) {
    const att = detailTargets[i];
    const offset = coordOffsets[i % coordOffsets.length];
    const lat = BASE_LAT + offset.dLat;
    const lng = BASE_LNG + offset.dLng;
    const ip  = sampleIPs[i % sampleIPs.length];
    const confidence = 0.91 + i * 0.02; // 0.91, 0.93, 0.95, ...
    const imagePath  = `/uploads/faces/${att.attendanceId}.jpg`;
    const deviceInfo = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36';

    await prisma.$executeRaw`
      INSERT INTO attendance_details (
        detail_id,
        attendance_id,
        image_path,
        confidence,
        recognition_result,
        ip_address,
        student_location,
        device_info,
        captured_at
      )
      SELECT
        uuidv7(),
        ${att.attendanceId}::uuid,
        ${imagePath}::varchar,
        ${confidence}::double precision,
        ${'success'}::"RecognitionResult",
        ${ip}::varchar,
        ST_SetSRID(
          ST_Point(${lng}::double precision, ${lat}::double precision),
          4326
        )::geography,
        ${deviceInfo}::varchar,
        NOW()
      WHERE NOT EXISTS (
        SELECT 1 FROM attendance_details
        WHERE attendance_id = ${att.attendanceId}::uuid
      )
    `;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 15. ATTENDANCE DISPUTES
  //     Pick the first 3 absent records; one dispute per status variant.
  //     Idempotency: findFirst before create.
  // ──────────────────────────────────────────────────────────────────────────
  console.log('⚖️  [15/17] Attendance disputes...');

  const absentRecords = seededAttendances
    .filter((a) => a.status === AttendanceStatus.absent)
    .slice(0, 3);

  const disputeVariants: Array<{
    reason: string;
    status: DisputeStatus;
    lecturerNote: string | null;
    resolvedAt: Date | null;
    resolvedBy: string | null;
  }> = [
    {
      reason:
        'Em có mặt tại lớp đúng giờ nhưng Wi-Fi phòng B4-101 bị chập chờn lúc điểm danh nên hệ thống chưa ghi nhận. Em gửi kèm ảnh chụp màn hình lúc thực hiện điểm danh ạ.',
      status: DisputeStatus.pending,
      lecturerNote: null,
      resolvedAt: null,
      resolvedBy: null,
    },
    {
      reason:
        'Em có báo trước qua email và xin phép giảng viên đầu giờ do đi khám sức khỏe định kỳ theo lịch của trường, mong thầy cập nhật trạng thái vắng có phép giúp em ạ.',
      status: DisputeStatus.approved,
      lecturerNote: 'Đã đối chiếu email xin phép và danh sách tại lớp, chấp thuận chuyển sang Có phép.',
      resolvedAt: new Date('2026-10-05T07:20:00Z'),
      resolvedBy: lecNguyen.userId,
    },
    {
      reason:
        'Điện thoại em hết pin lúc đầu giờ nên không quét khuôn mặt trên ứng dụng được ạ.',
      status: DisputeStatus.rejected,
      lecturerNote: 'Sinh viên không báo trực tiếp với giảng viên tại lớp trong buổi học.',
      resolvedAt: new Date('2026-10-06T09:00:00Z'),
      resolvedBy: lecTran.userId,
    },
  ];

  for (let i = 0; i < absentRecords.length; i++) {
    const att = absentRecords[i];
    const existing = await prisma.attendanceDispute.findFirst({
      where: { attendanceId: att.attendanceId },
    });
    if (existing) continue;

    await prisma.attendanceDispute.create({
      data: {
        attendanceId: att.attendanceId,
        evidenceImagePath: `/uploads/disputes/${att.attendanceId}_evidence.jpg`,
        ...disputeVariants[i],
      },
    });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 16. SYSTEM CONFIGURATIONS (upsert by @id = configId)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('⚙️  [16/17] System configurations...');

  const configs = [
    {
      configId: 'face_recognition.min_confidence',
      configValue: '0.70',
      description:
        'Minimum cosine similarity score (0–1) required to accept a face recognition match. Values below this threshold are treated as unrecognised.',
    },
    {
      configId: 'gps.default_radius_meters',
      configValue: '50',
      description:
        'Default geofence radius in metres applied when a room has no custom radius override.',
    },
    {
      configId: 'session.early_buffer_minutes',
      configValue: '10',
      description:
        'Minutes before session start that check-in gate opens for students.',
    },
    {
      configId: 'session.grace_period_minutes',
      configValue: '15',
      description:
        'Number of minutes after session start within which a check-in is recorded as "present".',
    },
    {
      configId: 'session.max_late_minutes',
      configValue: '30',
      description:
        'Number of minutes after session start within which a check-in is recorded as "late". After this time, automatic check-in window closes.',
    },
    {
      configId: 'network.enforcement_enabled',
      configValue: 'true',
      description:
        'When true, check-in requests are rejected if the client IP is not present in the allowed_network table.',
    },
    {
      configId: 'face.liveness_threshold',
      configValue: '0.75',
      description:
        'Minimum liveness detection score (0–1) required to pass the anti-spoofing check in the FastAPI inference layer.',
    },
  ];

  await Promise.all(
    configs.map((c) =>
      prisma.systemConfiguration.upsert({
        where: { configId: c.configId },
        update: { configValue: c.configValue, description: c.description },
        create: { ...c, updatedBy: adminUser.userId },
      }),
    ),
  );

  // ──────────────────────────────────────────────────────────────────────────
  // 17. AUDIT LOGS (append-only — guarded by count to avoid duplicating)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('📜 [17/17] Audit logs...');

  const existingLogCount = await prisma.auditLog.count();
  if (existingLogCount < 6) {
    await prisma.auditLog.createMany({
      data: [
        {
          actorId: adminUser.userId,
          actionType: 'AUTH_LOGIN',
          status: 'success',
          payloadDetails: { ip: '172.16.1.1', userAgent: 'Mozilla/5.0 (Windows NT 10.0)' },
        },
        {
          actorId: lecNguyen.userId,
          actionType: 'AUTH_LOGIN',
          status: 'success',
          payloadDetails: { ip: '172.16.1.42', userAgent: 'Mozilla/5.0 (Macintosh)' },
        },
        {
          actorId: studentUsers[0].userId,
          sessionId: classSessions[0].sessionId,
          actionType: 'ATTENDANCE_CHECKIN',
          status: 'success',
          payloadDetails: { method: 'SELF_CHECKIN', confidence: 0.97, liveness: 0.91 },
        },
        {
          actorId: studentUsers[3].userId,
          sessionId: classSessions[0].sessionId,
          actionType: 'ATTENDANCE_CHECKIN',
          status: 'failure',
          failureReason: 'FACE_RECOGNITION_BELOW_THRESHOLD',
          payloadDetails: { confidence: 0.61, threshold: 0.85 },
        },
        {
          actorId: adminUser.userId,
          configId: 'face_recognition.min_confidence',
          actionType: 'CONFIG_UPDATE',
          status: 'success',
          payloadDetails: { previousValue: '0.80', newValue: '0.85' },
        },
        {
          actorId: lecNguyen.userId,
          sessionId: classSessions[1].sessionId,
          actionType: 'SESSION_START',
          status: 'success',
          payloadDetails: { sectionId: secCS101.sectionId, validations: { network: true, gps: true, face: true } },
        },
      ],
    });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n' + '─'.repeat(60));
  console.log('✅ Seed complete!');
  console.log('─'.repeat(60));
  console.log('  Roles            : 3  (admin · lecturer · student)');
  console.log('  Users            : 12 (1 admin · 3 lecturers · 8 students)');
  console.log('  Lecturer profiles: 3');
  console.log('  Student profiles : 8  (face_embedding = NULL; AI pipeline pending)');
  console.log('  Semesters        : 2  (HK1 inactive · HK2 active)');
  console.log('  Subjects         : 6');
  console.log('  Rooms            : 4  (PostGIS geography inserted via $executeRaw)');
  console.log('  Allowed networks : 2');
  console.log('  Class sections   : 6');
  console.log('  Section schedules: 6');
  console.log('  Enrollments      : 24');
  console.log('  Class sessions   : 12 (2 completed per section)');
  console.log(`  Attendances      : ${seededAttendances.length}`);
  console.log(`  Attendance details: ${detailTargets.length} (GPS via $executeRaw)`);
  console.log('  Attendance disputes: 3 (pending · approved · rejected)');
  console.log('  System configs   : 5');
  console.log('  Audit logs       : 6');
  console.log('─'.repeat(60));
  console.log('  🔑 Default password for all accounts: SeedPass@2025');
  console.log('─'.repeat(60));
}

// =============================================================================
// ENTRY POINT
// =============================================================================
main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err: unknown) => {
    console.error('\n❌ Seed failed:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
