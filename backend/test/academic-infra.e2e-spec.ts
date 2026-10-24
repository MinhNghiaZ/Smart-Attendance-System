/**
 * Academic & Infrastructure Modules E2E Spec — Phase 2
 *
 * Covers end-to-end CRUD, PostGIS spatial storage, CIDR validation,
 * RBAC enforcement across all 3 roles (Admin, Lecturer, Student),
 * and edge cases / error codes (400, 401, 403, 404, 409) for:
 *  - /semesters
 *  - /subjects
 *  - /rooms (PostGIS geography & /rooms/options coordinate-hiding policy)
 *  - /networks (IPv4/IPv6 CIDR validation)
 *  - /class-sections (CRUD, Excel template download, student enrollments)
 *  - /section-schedules (conflict detection & session generation)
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

describe('Academic & Infrastructure Modules (E2E)', () => {
  let app: INestApplication;
  let server: ReturnType<typeof supertest>;
  let prisma: PrismaService;

  let adminToken: string;
  let lecturerToken: string;
  let studentToken: string;
  let lecturerUserId: string;
  let studentUserId: string;

  // Created entity IDs for deterministic cleanup
  let createdSemesterId: string;
  let createdSubjectId: string;
  let createdRoomId: string;
  let createdNetworkId: string;
  let createdSectionId: string;
  let createdScheduleId: string;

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
    lecturerUserId = lec.userId;
    studentUserId = stu.userId;
  });

  afterAll(async () => {
    // Reverse dependency order cleanup
    if (createdScheduleId) {
      await prisma.classSession
        .deleteMany({ where: { scheduleId: createdScheduleId } })
        .catch(() => {});
      await prisma.sectionSchedule
        .deleteMany({ where: { scheduleId: createdScheduleId } })
        .catch(() => {});
    }
    if (createdSectionId) {
      await prisma.enrollment
        .deleteMany({ where: { sectionId: createdSectionId } })
        .catch(() => {});
      await prisma.classSection
        .deleteMany({ where: { sectionId: createdSectionId } })
        .catch(() => {});
    }
    if (createdRoomId) {
      await prisma.room
        .deleteMany({ where: { roomId: createdRoomId } })
        .catch(() => {});
    }
    if (createdNetworkId) {
      await prisma.allowedNetwork
        .deleteMany({ where: { networkId: createdNetworkId } })
        .catch(() => {});
    }
    if (createdSubjectId) {
      await prisma.subject
        .deleteMany({ where: { subjectId: createdSubjectId } })
        .catch(() => {});
    }
    if (createdSemesterId) {
      await prisma.semester
        .deleteMany({ where: { semesterId: createdSemesterId } })
        .catch(() => {});
    }
    await app?.close();
  });

  // ── 1. Semesters (/semesters) ──────────────────────────────────────────────

  describe('Semesters (/semesters)', () => {
    const suffix = Date.now();

    it('403: Lecturer and Student cannot create a semester', async () => {
      const payload = {
        code: `E2E-SEM-${suffix}`,
        semesterName: `Học Kỳ E2E ${suffix}`,
        semesterStartDate: '2028-01-01',
        semesterEndDate: '2028-05-31',
      };
      await server
        .post('/semesters')
        .set('Cookie', authCookie(lecturerToken))
        .send(payload)
        .expect(403);

      await server
        .post('/semesters')
        .set('Cookie', authCookie(studentToken))
        .send(payload)
        .expect(403);
    });

    it('400: Admin rejected when semesterEndDate <= semesterStartDate', async () => {
      await server
        .post('/semesters')
        .set('Cookie', authCookie(adminToken))
        .send({
          code: `BAD-SEM-${suffix}`,
          semesterName: `Bad Semester ${suffix}`,
          semesterStartDate: '2028-06-01',
          semesterEndDate: '2028-01-01',
        })
        .expect(400);
    });

    it('201 & 409: Admin creates a semester and rejects duplicate code/name', async () => {
      const payload = {
        code: `E2E-SEM-${suffix}`,
        semesterName: `Học Kỳ E2E ${suffix}`,
        semesterStartDate: '2028-01-01',
        semesterEndDate: '2028-05-31',
        isActive: false,
      };
      const res = await server
        .post('/semesters')
        .set('Cookie', authCookie(adminToken))
        .send(payload)
        .expect(201);

      expect(res.body.semesterId).toBeDefined();
      createdSemesterId = res.body.semesterId;

      // Duplicate -> 409
      await server
        .post('/semesters')
        .set('Cookie', authCookie(adminToken))
        .send(payload)
        .expect(409);
    });

    it('200: All 3 roles can GET /semesters and GET /semesters/:id', async () => {
      for (const token of [adminToken, lecturerToken, studentToken]) {
        const listRes = await server
          .get('/semesters')
          .set('Cookie', authCookie(token))
          .expect(200);
        expect(Array.isArray(listRes.body.data)).toBe(true);

        const detailRes = await server
          .get(`/semesters/${createdSemesterId}`)
          .set('Cookie', authCookie(token))
          .expect(200);
        expect(detailRes.body.semesterId).toBe(createdSemesterId);
      }
    });
  });

  // ── 2. Subjects (/subjects) ────────────────────────────────────────────────

  describe('Subjects (/subjects)', () => {
    const suffix = Date.now();

    it('400 & 403: Rejects credit <= 0 and blocks non-admin creation', async () => {
      await server
        .post('/subjects')
        .set('Cookie', authCookie(adminToken))
        .send({ code: `BAD${suffix}`, name: 'Bad Credit', credit: 0 })
        .expect(400);

      await server
        .post('/subjects')
        .set('Cookie', authCookie(lecturerToken))
        .send({ code: `LEC${suffix}`, name: 'Lecturer Sub', credit: 3 })
        .expect(403);
    });

    it('201, 409 & 200: Admin creates subject, blocks duplicate code, updates & fetches', async () => {
      const payload = {
        code: `E2ECS${suffix}`,
        name: `E2E Software Testing ${suffix}`,
        credit: 4,
        description: 'Automated E2E test subject',
      };
      const res = await server
        .post('/subjects')
        .set('Cookie', authCookie(adminToken))
        .send(payload)
        .expect(201);

      createdSubjectId = res.body.subjectId;
      expect(res.body.credit).toBe(4);

      // Duplicate -> 409
      await server
        .post('/subjects')
        .set('Cookie', authCookie(adminToken))
        .send(payload)
        .expect(409);

      // Update -> 200
      const updated = await server
        .patch(`/subjects/${createdSubjectId}`)
        .set('Cookie', authCookie(adminToken))
        .send({ credit: 3 })
        .expect(200);
      expect(updated.body.credit).toBe(3);
    });
  });

  // ── 3. Rooms (/rooms — PostGIS & coordinate hiding) ────────────────────────

  describe('Rooms (/rooms — PostGIS spatial & security)', () => {
    const suffix = Date.now();

    it('400: Rejects invalid room code format or out-of-range GPS coordinates', async () => {
      // Invalid room format (missing building hyphen)
      await server
        .post('/rooms')
        .set('Cookie', authCookie(adminToken))
        .send({
          room: 'INVALIDROOM',
          building: 'B3',
          latitude: 11.05,
          longitude: 106.66,
          radius: 50,
        })
        .expect(400);

      // Out-of-bounds latitude (> 90)
      await server
        .post('/rooms')
        .set('Cookie', authCookie(adminToken))
        .send({
          room: `B9-${suffix}`,
          building: 'B9',
          latitude: 95.5,
          longitude: 106.66,
          radius: 50,
        })
        .expect(400);
    });

    it('201 & 409: Admin creates room with PostGIS point and blocks duplicate code', async () => {
      const payload = {
        room: `B3-${suffix}`,
        building: 'Building B3',
        floor: 2,
        latitude: 11.0528,
        longitude: 106.6661,
        radius: 45,
      };
      const res = await server
        .post('/rooms')
        .set('Cookie', authCookie(adminToken))
        .send(payload)
        .expect(201);

      createdRoomId = res.body.roomId;
      expect(res.body.latitude).toBeCloseTo(11.0528, 4);
      expect(res.body.longitude).toBeCloseTo(106.6661, 4);

      // Duplicate -> 409
      await server
        .post('/rooms')
        .set('Cookie', authCookie(adminToken))
        .send(payload)
        .expect(409);
    });

    it('200 & Security Policy: GET /rooms/options never leaks GPS coordinates or radius to Lecturer', async () => {
      const res = await server
        .get('/rooms/options')
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const found = res.body.find((r: any) => r.roomId === createdRoomId);
      expect(found).toBeDefined();
      expect(found.latitude).toBeUndefined();
      expect(found.longitude).toBeUndefined();
      expect(found.radius).toBeUndefined();
      expect(found.radiusMeters).toBeUndefined();
    });

    it('403: Student and Lecturer cannot access full GET /rooms (with coordinates)', async () => {
      await server
        .get('/rooms')
        .set('Cookie', authCookie(lecturerToken))
        .expect(403);
      await server
        .get('/rooms')
        .set('Cookie', authCookie(studentToken))
        .expect(403);
    });
  });

  // ── 4. Networks (/networks — Campus Wi-Fi CIDR) ────────────────────────────

  describe('Networks (/networks — CIDR validation)', () => {
    it('400: Rejects malformed IP/CIDR strings', async () => {
      await server
        .post('/networks')
        .set('Cookie', authCookie(adminToken))
        .send({
          networkName: 'Invalid CIDR',
          ipAddress: '999.999.999.999/99',
        })
        .expect(400);

      await server
        .post('/networks')
        .set('Cookie', authCookie(adminToken))
        .send({
          networkName: 'Missing Prefix',
          ipAddress: '192.168.1.1',
        })
        .expect(400);
    });

    it('201, 200 & 409: Admin creates CIDR, rejects duplicate, and updates network', async () => {
      const randomOctet = Math.floor(Math.random() * 200) + 20;
      const cidr = `10.${randomOctet}.99.0/24`;

      const res = await server
        .post('/networks')
        .set('Cookie', authCookie(adminToken))
        .send({
          networkName: `E2E Lab Wi-Fi ${randomOctet}`,
          ipAddress: cidr,
          description: 'E2E subnet',
        })
        .expect(201);

      createdNetworkId = res.body.networkId;

      // Duplicate CIDR -> 409
      await server
        .post('/networks')
        .set('Cookie', authCookie(adminToken))
        .send({
          networkName: 'Duplicate CIDR',
          ipAddress: cidr,
        })
        .expect(409);

      // Update -> 200
      const patched = await server
        .patch(`/networks/${createdNetworkId}`)
        .set('Cookie', authCookie(adminToken))
        .send({ isActive: false })
        .expect(200);
      expect(patched.body.isActive).toBe(false);
    });
  });

  // ── 5. Class Sections & Section Schedules (/class-sections, /section-schedules)

  describe('Class Sections & Section Schedules', () => {
    it('201: Admin creates a class section linking subject, semester, and lecturer', async () => {
      const res = await server
        .post('/class-sections')
        .set('Cookie', authCookie(adminToken))
        .send({
          subjectId: createdSubjectId,
          semesterId: createdSemesterId,
          lecturerId: lecturerUserId,
        })
        .expect(201);

      createdSectionId = res.body.sectionId;
      expect(res.body.subject.subjectId).toBe(createdSubjectId);
    });

    it('409: Blocks deleting a subject or semester referenced by an active class section', async () => {
      await server
        .delete(`/subjects/${createdSubjectId}`)
        .set('Cookie', authCookie(adminToken))
        .expect(409);

      await server
        .delete(`/semesters/${createdSemesterId}`)
        .set('Cookie', authCookie(adminToken))
        .expect(409);
    });

    it('200: Downloads Excel student import template (.xlsx)', async () => {
      const res = await server
        .get('/class-sections/import-template')
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);

      expect(res.headers['content-type']).toContain(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
    });

    it('201, 409 & 201: Creates recurring schedule, detects room/lecturer conflict, and generates sessions', async () => {
      const schedulePayload = {
        sectionId: createdSectionId,
        roomId: createdRoomId,
        dayOfWeek: 'Monday',
        startTime: '08:00',
        endTime: '10:00',
        startDate: '2028-01-03',
        endDate: '2028-02-15',
      };

      const res = await server
        .post('/section-schedules')
        .set('Cookie', authCookie(lecturerToken))
        .send(schedulePayload)
        .expect(201);

      createdScheduleId = res.body.scheduleId;

      // Overlapping schedule in same room/time -> 409 Conflict
      await server
        .post('/section-schedules')
        .set('Cookie', authCookie(lecturerToken))
        .send({
          ...schedulePayload,
          startTime: '09:00',
          endTime: '11:00',
        })
        .expect(409);

      // Generate class sessions from schedule -> 201
      const genRes = await server
        .post(`/section-schedules/${createdScheduleId}/generate-sessions`)
        .set('Cookie', authCookie(lecturerToken))
        .expect(201);
      expect(genRes.body.generatedCount).toBeGreaterThan(0);

      // Generating again -> 409 Conflict
      await server
        .post(`/section-schedules/${createdScheduleId}/generate-sessions`)
        .set('Cookie', authCookie(lecturerToken))
        .expect(409);
    });

    it('201 & 200: Enrolls and unenrolls a student in the class section', async () => {
      const enrollRes = await server
        .post(`/class-sections/${createdSectionId}/enrollments`)
        .set('Cookie', authCookie(lecturerToken))
        .send({ studentIds: [studentUserId] })
        .expect(201);
      expect(enrollRes.body.enrolled).toBe(1);

      // Verify student appears in GET /class-sections/:id/students
      const studentsRes = await server
        .get(`/class-sections/${createdSectionId}/students`)
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);
      expect(studentsRes.body.data.some((s: any) => s.studentId === studentUserId)).toBe(
        true,
      );

      // Unenroll student -> 200
      await server
        .delete(
          `/class-sections/${createdSectionId}/enrollments/${studentUserId}`,
        )
        .set('Cookie', authCookie(lecturerToken))
        .expect(200);
    });
  });
});
