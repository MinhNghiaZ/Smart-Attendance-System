/**
 * Attendance, Biometrics, Disputes, Dashboard & AuditLogs E2E Spec — Phase 2
 *
 * Tests full end-to-end business flows and error codes across all 3 roles:
 *  - /dashboard (Admin, Lecturer, Student KPIs & active sessions)
 *  - /lecturer/timetable (schedules, weekly sessions, reschedule, cancel, make-up)
 *  - /biometrics (upload validation, magic bytes, IDOR protection)
 *  - /attendance (today sessions, history, session controls, single & batch override, check-in guards)
 *  - /disputes (student create, duplicate 409, IDOR 403, lecturer approve -> updates attendance status)
 *  - /audit-logs (Admin unified activity logs, filtering & RBAC 403)
 */

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import supertest from 'supertest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { CustomValidationPipe } from '../src/common/pipes/validation.pipe';
import { PrismaService } from '../src/database/prisma.service';

function extractCookie(
  res: supertest.Response,
  name: string,
): string | undefined {
  const header = res.headers['set-cookie'] as string[] | string | undefined;
  if (!header) return undefined;
  const cookies = Array.isArray(header) ? header : [header];
  const match = cookies.find((c) => c.startsWith(`${name}=`));
  if (!match) return undefined;
  return match.split(';')[0].split('=').slice(1).join('=');
}

function authCookie(token: string): string {
  return `access_token=${token}`;
}

async function loginAs(
  server: ReturnType<typeof supertest>,
  username: string,
  password = 'SeedPass@2025',
): Promise<string> {
  const res = await server
    .post('/auth/login')
    .send({ username, password })
    .expect(200);
  const token = extractCookie(res, 'access_token');
  if (!token) throw new Error(`Login failed for ${username}`);
  return token;
}

describe('Attendance, Biometrics, Disputes, Dashboard & AuditLogs (E2E)', () => {
  let app: INestApplication;
  let server: ReturnType<typeof supertest>;
  let prisma: PrismaService;

  let adminToken: string;
  let lecturerToken: string;
  let studentToken: string;

  let lecturerUserId: string;
  let studentUserId: string;
  let otherStudentUserId: string;
  let seededSessionId: string;
  let testAttendanceId: string;
  let createdDisputeId: string;

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const IORedis = require('ioredis') as typeof import('ioredis');
    const redis = new IORedis.default({
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      password: process.env.REDIS_PASSWORD,
      lazyConnect: true,
    });
    await redis.connect();
    const keys = await redis.keys('throttler:*');
    if (keys.length > 0) await redis.del(...keys);
    await redis.quit();

    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(new CustomValidationPipe());
    app.use(cookieParser());
    await app.init();

    server = supertest(app.getHttpServer());
    prisma = module.get<PrismaService>(PrismaService);

    adminToken = await loginAs(server, 'admin');
    lecturerToken = await loginAs(server, 'lec_nguyen');
    studentToken = await loginAs(server, 'stu_2211001');

    const lec = await prisma.user.findUniqueOrThrow({
      where: { username: 'lec_nguyen' },
    });
    const stu = await prisma.user.findUniqueOrThrow({
      where: { username: 'stu_2211001' },
    });
    const otherStu = await prisma.user.findFirstOrThrow({
      where: {
        role: { roleName: 'student' },
        NOT: { userId: stu.userId },
      },
    });
    lecturerUserId = lec.userId;
    studentUserId = stu.userId;
    otherStudentUserId = otherStu.userId;

    // Find a session taught by lec_nguyen where stu_2211001 is enrolled
    const enrollment = await prisma.enrollment.findFirstOrThrow({
      where: {
        studentId: studentUserId,
        section: { lecturerId: lecturerUserId },
      },
      include: {
        section: {
          include: {
            sectionSchedules: {
              include: { classSessions: { take: 1 } },
            },
          },
        },
      },
    });

    seededSessionId =
      enrollment.section.sectionSchedules[0]?.classSessions[0]?.sessionId ?? '';

    // Ensure an attendance record exists for dispute & override E2E tests
    const existingAtt = await prisma.attendance.findFirst({
      where: {
        sessionId: seededSessionId,
        enrollmentId: enrollment.enrollmentId,
      },
    });
    if (existingAtt) {
      testAttendanceId = existingAtt.attendanceId;
    } else {
      const createdAtt = await prisma.attendance.create({
        data: {
          sessionId: seededSessionId,
          enrollmentId: enrollment.enrollmentId,
          status: 'absent',
        },
      });
      testAttendanceId = createdAtt.attendanceId;
    }

    // Clear any pending dispute on testAttendanceId before running
    await prisma.attendanceDispute.deleteMany({
      where: { attendanceId: testAttendanceId },
    });
  });

  afterAll(async () => {
    if (createdDisputeId) {
      await prisma.attendanceDispute
        .deleteMany({ where: { disputeId: createdDisputeId } })
        .catch(() => {});
    }
    await app?.close();
  });

  // ── 1. Dashboard & Timetable (/dashboard, /lecturer/timetable) ─────────────

  describe('Dashboard & Lecturer Timetable (3 Roles RBAC)', () => {
    it('200 & 403: Admin dashboard endpoints enforce admin-only RBAC', async () => {
      const stats = await server
        .get('/dashboard/admin/stats')
        .set('Cookie', authCookie(adminToken))
        .expect(200);
      expect(typeof stats.body.totalStudents).toBe('number');

      const active = await server
        .get('/dashboard/admin/active-classes')
        .set('Cookie', authCookie(adminToken))
        .expect(200);
      expect(Array.isArray(active.body)).toBe(true);

      await server
        .get('/dashboard/admin/stats')
        .set('Cookie', authCookie(lecturerToken))
        .expect(403);
      await server
        .get('/dashboard/admin/stats')
        .set('Cookie', authCookie(studentToken))
        .expect(403);
    });

    it('200 & 403: Lecturer dashboard & timetable endpoints work for Lecturer and block Student', async () => {
      const lecStats = await server
        .get('/dashboard/lecturer/stats')
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);
      expect(typeof lecStats.body.assignedClassesCount).toBe('number');

      await server
        .get('/dashboard/lecturer/today-sessions')
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);

      const schedules = await server
        .get('/lecturer/timetable/schedules')
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);
      expect(Array.isArray(schedules.body)).toBe(true);

      const sessions = await server
        .get('/lecturer/timetable/sessions')
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);
      expect(Array.isArray(sessions.body)).toBe(true);

      await server
        .get('/lecturer/timetable/schedules')
        .set('Cookie', authCookie(studentToken))
        .expect(403);
    });

    it('200 & 403: Student dashboard stats endpoint works for Student and blocks Lecturer', async () => {
      const stuStats = await server
        .get('/dashboard/student/stats')
        .set('Cookie', authCookie(studentToken))
        .expect(200);
      expect(typeof stuStats.body.overallAttendanceRate).toBe('number');

      await server
        .get('/dashboard/student/stats')
        .set('Cookie', authCookie(lecturerToken))
        .expect(403);
    });
  });

  // ── 2. Biometrics Validation & IDOR (/biometrics) ──────────────────────────

  describe('Biometrics Validation & IDOR (/biometrics)', () => {
    it('403: Rejects POST /biometrics/register when no file is uploaded', async () => {
      await server
        .post('/biometrics/register')
        .set('Cookie', authCookie(studentToken))
        .expect(403);
    });

    it('403: Blocks Student from viewing another student biometric image (IDOR)', async () => {
      await server
        .get(`/biometrics/image/${otherStudentUserId}`)
        .set('Cookie', authCookie(studentToken))
        .expect(403);
    });

    it('400: Rejects spoofed magic bytes when student profile has no prior image', async () => {
      // Create a temporary student without biometric data to test magic bytes validation
      const tmpUserRes = await server
        .post('/users')
        .set('Cookie', authCookie(adminToken))
        .send({
          username: `bio_e2e_${Date.now()}`,
          email: `bio_e2e_${Date.now()}@test.edu.vn`,
          fullName: 'Biometric E2E Student',
          roleName: 'student',
        })
        .expect(201);
      const tmpStudentId = tmpUserRes.body.userId;

      try {
        // Admin uploads a fake JPEG (text bytes) on behalf of tmpStudentId
        const res = await server
          .post(`/biometrics/register?studentId=${tmpStudentId}`)
          .set('Cookie', authCookie(adminToken))
          .attach('file', Buffer.from('not-a-real-jpeg-file'), {
            filename: 'spoof.jpg',
            contentType: 'image/jpeg',
          })
          .expect(400);

        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      } finally {
        await prisma.user.deleteMany({ where: { userId: tmpStudentId } });
      }
    });
  });

  // ── 3. Attendance Flows, Controls & Overrides (/attendance) ────────────────

  describe('Attendance Flows, Controls & Overrides (/attendance)', () => {
    it('200: Student can fetch today sessions and attendance history', async () => {
      const todayRes = await server
        .get('/attendance/sessions/today')
        .set('Cookie', authCookie(studentToken))
        .expect(200);
      expect(Array.isArray(todayRes.body)).toBe(true);

      const historyRes = await server
        .get('/attendance/history')
        .set('Cookie', authCookie(studentToken))
        .expect(200);
      expect(Array.isArray(historyRes.body)).toBe(true);
    });

    it('200 & 403: Lecturer can view session attendance, toggle session controls, and override attendance', async () => {
      // View session attendance roster
      const roster = await server
        .get(`/attendance/sessions/${seededSessionId}`)
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);
      expect(roster.body.session.sessionId).toBe(seededSessionId);

      // Student is forbidden from viewing full session roster
      await server
        .get(`/attendance/sessions/${seededSessionId}`)
        .set('Cookie', authCookie(studentToken))
        .expect(403);

      // Update session security controls
      const controls = await server
        .patch(`/attendance/sessions/${seededSessionId}/controls`)
        .set('Cookie', authCookie(lecturerToken))
        .send({
          gpsValidationEnabled: true,
          networkValidationEnabled: true,
          faceValidationEnabled: true,
        })
        .expect(200);
      expect(controls.body.gpsValidationEnabled).toBe(true);

      // Single attendance manual override -> set to 'late'
      const singleOverride = await server
        .patch(`/attendance/${testAttendanceId}`)
        .set('Cookie', authCookie(lecturerToken))
        .send({
          status: 'late',
          reason: 'E2E test manual override to late',
        })
        .expect(200);
      expect(singleOverride.body.status).toBe('late');

      // Batch attendance override -> set to 'absent' for dispute testing
      const batchOverride = await server
        .patch(`/attendance/sessions/${seededSessionId}/records`)
        .set('Cookie', authCookie(lecturerToken))
        .send({
          records: [
            {
              studentId: studentUserId,
              status: 'absent',
              reason: 'Reset to absent for E2E dispute test',
            },
          ],
        })
        .expect(200);
      expect(batchOverride.body.overridden).toBe(1);
    });

    it('400, 404 & 403: Student check-in validates DTO, job polling returns 404 for unknown job, and RBAC blocks cross-role SSE', async () => {
      // Missing fields in check-in DTO -> 400 VALIDATION_ERROR
      const badCheckin = await server
        .post('/attendance/check-in')
        .set('Cookie', authCookie(studentToken))
        .send({})
        .expect(400);
      expect(badCheckin.body.error.code).toBe('VALIDATION_ERROR');

      // Non-existent job polling -> 404 Not Found
      await server
        .get(`/attendance/jobs/${studentUserId}-nonexistent/status`)
        .set('Cookie', authCookie(studentToken))
        .expect(404);

      // Lecturer accessing student-only SSE job events -> 403 Forbidden (RolesGuard)
      await server
        .get(`/attendance/jobs/${studentUserId}-fakejob/events`)
        .set('Cookie', authCookie(lecturerToken))
        .expect(403);
    });
  });

  // ── 4. Disputes End-to-End Flow (/disputes) ────────────────────────────────

  describe('Disputes Flow (/disputes — Student Submit -> Lecturer Approve)', () => {
    it('201 & 409: Student submits a dispute and duplicate pending dispute is rejected with 409', async () => {
      const createRes = await server
        .post('/disputes')
        .set('Cookie', authCookie(studentToken))
        .send({
          attendanceId: testAttendanceId,
          reason: 'E2E Test: Camera bị mờ do ánh sáng phòng học',
        })
        .expect(201);

      createdDisputeId = createRes.body.disputeId;
      expect(createRes.body.status).toBe('pending');

      // Duplicate pending dispute -> 409 Conflict
      await server
        .post('/disputes')
        .set('Cookie', authCookie(studentToken))
        .send({
          attendanceId: testAttendanceId,
          reason: 'Duplicate dispute submission',
        })
        .expect(409);
    });

    it('200: Student, Lecturer, and Admin can list disputes scoped to their role', async () => {
      for (const token of [studentToken, lecturerToken, adminToken]) {
        const listRes = await server
          .get('/disputes')
          .set('Cookie', authCookie(token))
          .query({ status: 'pending' })
          .expect(200);
        expect(
          listRes.body.data.some((d: any) => d.disputeId === createdDisputeId),
        ).toBe(true);
      }
    });

    it('403 & 200: Student cannot resolve dispute; Lecturer approves dispute and attendance becomes excused', async () => {
      await server
        .patch(`/disputes/${createdDisputeId}`)
        .set('Cookie', authCookie(studentToken))
        .send({ status: 'approved' })
        .expect(403);

      const resolveRes = await server
        .patch(`/disputes/${createdDisputeId}`)
        .set('Cookie', authCookie(lecturerToken))
        .send({
          status: 'approved',
          lecturerNote: 'E2E Approved by Lecturer',
        })
        .expect(200);

      expect(resolveRes.body.status).toBe('approved');
      expect(resolveRes.body.lecturerNote).toBe('E2E Approved by Lecturer');

      // Verify underlying attendance record was updated to 'excused'
      const updatedAtt = await prisma.attendance.findUniqueOrThrow({
        where: { attendanceId: testAttendanceId },
      });
      expect(updatedAtt.status).toBe('excused');
    });
  });

  // ── 5. Audit Logs (/audit-logs) ────────────────────────────────────────────

  describe('Audit Logs (/audit-logs)', () => {
    it('403: Lecturer and Student are forbidden from accessing /audit-logs', async () => {
      await server
        .get('/audit-logs')
        .set('Cookie', authCookie(lecturerToken))
        .expect(403);
      await server
        .get('/audit-logs')
        .set('Cookie', authCookie(studentToken))
        .expect(403);
    });

    it('200: Admin queries paginated audit logs with summary and filters', async () => {
      const res = await server
        .get('/audit-logs')
        .set('Cookie', authCookie(adminToken))
        .query({ page: 1, limit: 15, category: 'attendance' })
        .expect(200);

      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.summary).toBeDefined();
      expect(typeof res.body.summary.total).toBe('number');
      expect(res.body.meta.page).toBe(1);
    });
  });
});
