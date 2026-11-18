import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AttendanceService } from './attendance.service';
import { AttendanceStorageService } from './services/attendance-storage.service';
import { ATTENDANCE_QUEUE_NAME } from './constants/attendance-queue.constants';

const mockPrisma = {
  classSession: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  attendance: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    upsert: jest.fn(),
    findMany: jest.fn(),
  },
  enrollment: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
  },
  auditLog: {
    create: jest.fn(),
  },
  $transaction: jest.fn(),
  $queryRaw: jest.fn(),
};

const mockQueue = {
  add: jest.fn(),
  getJob: jest.fn(),
};

const mockRedis = {
  publish: jest.fn().mockResolvedValue(1),
};

const mockAttendanceStorage = {
  saveAttendancePhoto: jest.fn(),
  decryptAttendancePhoto: jest.fn(),
  deleteAttendancePhoto: jest.fn(),
};

const LECTURER_ID = '018f0000-0000-7000-8000-000000000001';
const SESSION_ID = '018f0000-0000-7000-8000-000000000002';
const SECTION_ID = '018f0000-0000-7000-8000-000000000003';
const ATTENDANCE_ID = '018f0000-0000-7000-8000-000000000004';
const STUDENT_ID = '018f0000-0000-7000-8000-000000000005';
const ENROLLMENT_ID = '018f0000-0000-7000-8000-000000000006';

describe('AttendanceService', () => {
  let service: AttendanceService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceService,
        { provide: getQueueToken(ATTENDANCE_QUEUE_NAME), useValue: mockQueue },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
        { provide: AttendanceStorageService, useValue: mockAttendanceStorage },
      ],
    }).compile();

    service = module.get<AttendanceService>(AttendanceService);
    jest.clearAllMocks();
  });

  // ── enqueueCheckIn ─────────────────────────────────────────────────────────

  describe('enqueueCheckIn', () => {
    const dto = { sessionId: SESSION_ID } as any;
    const ipAddress = '127.0.0.1';

    it('should throw ConflictException when attendance is MANUAL-locked', async () => {
      mockPrisma.attendance.findFirst.mockResolvedValue({
        checkInMethod: 'MANUAL',
      });

      await expect(
        service.enqueueCheckIn(STUDENT_ID, dto, ipAddress),
      ).rejects.toThrow(ConflictException);
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when student is already marked present or late', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(null);
      mockPrisma.attendance.findFirst.mockResolvedValue({
        status: 'present',
      });

      await expect(
        service.enqueueCheckIn(STUDENT_ID, dto, ipAddress),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw BadRequestException when isReRegistration is true but student has no face in DB', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(null);
      mockPrisma.attendance.findFirst.mockResolvedValue(null);
      mockPrisma.$queryRaw = jest.fn().mockResolvedValue([]); // No face

      await expect(
        service.enqueueCheckIn(
          STUDENT_ID,
          { ...dto, isReRegistration: true },
          ipAddress,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when isReRegistration is true but no prior failed attempt exists in session', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(null);
      mockPrisma.attendance.findFirst.mockResolvedValue(null); // No attendance row at all
      mockPrisma.$queryRaw = jest
        .fn()
        .mockResolvedValue([{ faceEmbedding: 'present' }]);

      await expect(
        service.enqueueCheckIn(
          STUDENT_ID,
          { ...dto, isReRegistration: true },
          ipAddress,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should pass isReRegistration to job when prerequisites are satisfied', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(null);
      mockPrisma.attendance.findFirst.mockResolvedValue({
        status: 'pending',
        note: '[AUTO] LOW_SIMILARITY',
      });
      mockPrisma.$queryRaw = jest
        .fn()
        .mockResolvedValue([{ faceEmbedding: 'present' }]);
      mockQueue.add.mockResolvedValue({ id: 'job-123' });

      const res = await service.enqueueCheckIn(
        STUDENT_ID,
        { ...dto, isReRegistration: true },
        ipAddress,
      );

      expect(res.jobId).toBe('job-123');
      expect(mockQueue.add).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          isReRegistration: true,
        }),
        expect.any(Object),
      );
    });

    it('should throw BadRequestException when session is cancelled', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'cancelled',
      });

      await expect(
        service.enqueueCheckIn(STUDENT_ID, dto, ipAddress),
      ).rejects.toThrow(BadRequestException);
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when session is completed', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'completed',
      });

      await expect(
        service.enqueueCheckIn(STUDENT_ID, dto, ipAddress),
      ).rejects.toThrow(BadRequestException);
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException (SESSION_NOT_STARTED) when checking in before early buffer (-10m)', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const futureMinutes = (currentMinutes + 30) % (24 * 60);
      const startTime = new Date(
        Date.UTC(
          1970,
          0,
          1,
          Math.floor(futureMinutes / 60),
          futureMinutes % 60,
        ),
      );

      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'scheduled',
        schedule: { startTime },
      });

      await expect(
        service.enqueueCheckIn(STUDENT_ID, dto, ipAddress),
      ).rejects.toThrow(BadRequestException);
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException (CHECKIN_EXPIRED) when checking in after max late minutes (+30m)', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const pastMinutes = (currentMinutes - 45 + 24 * 60) % (24 * 60);
      const startTime = new Date(
        Date.UTC(1970, 0, 1, Math.floor(pastMinutes / 60), pastMinutes % 60),
      );

      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'scheduled',
        schedule: { startTime },
      });

      await expect(
        service.enqueueCheckIn(STUDENT_ID, dto, ipAddress),
      ).rejects.toThrow(BadRequestException);
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should respect lecturer configured maxLateMinutes (e.g. allows check-in at +45m when maxLateMinutes is 50)', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const pastMinutes = (currentMinutes - 45 + 24 * 60) % (24 * 60);
      const startTime = new Date(
        Date.UTC(1970, 0, 1, Math.floor(pastMinutes / 60), pastMinutes % 60),
      );

      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'scheduled',
        maxLateMinutes: 50,
        schedule: { startTime, section: { maxLateMinutes: 30 } },
      });
      mockPrisma.attendance.findFirst.mockResolvedValue(null);
      mockQueue.add.mockResolvedValue({ id: 'job-extended' });

      const result = await service.enqueueCheckIn(STUDENT_ID, dto, ipAddress);

      expect(mockQueue.add).toHaveBeenCalled();
      expect(result.status).toBe('queued');
    });

    it('should enqueue successfully when checking in within valid window', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const pastMinutes = (currentMinutes - 10 + 24 * 60) % (24 * 60);
      const startTime = new Date(
        Date.UTC(1970, 0, 1, Math.floor(pastMinutes / 60), pastMinutes % 60),
      );

      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'scheduled',
        schedule: { startTime },
      });
      mockPrisma.attendance.findFirst.mockResolvedValue(null);
      mockQueue.add.mockResolvedValue({ id: 'job-valid' });

      const result = await service.enqueueCheckIn(STUDENT_ID, dto, ipAddress);

      expect(mockQueue.add).toHaveBeenCalled();
      expect(result.status).toBe('queued');
    });

    it('should enqueue successfully when no prior attendance record exists', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(null);
      mockPrisma.attendance.findFirst.mockResolvedValue(null);
      mockQueue.add.mockResolvedValue({ id: 'job-1' });

      const result = await service.enqueueCheckIn(STUDENT_ID, dto, ipAddress);

      expect(mockQueue.add).toHaveBeenCalled();
      expect(result.status).toBe('queued');
    });

    it('should enqueue successfully when prior record is not MANUAL (system absent)', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(null);
      mockPrisma.attendance.findFirst.mockResolvedValue({
        checkInMethod: 'SELF_CHECKIN',
      });
      mockQueue.add.mockResolvedValue({ id: 'job-2' });

      const result = await service.enqueueCheckIn(STUDENT_ID, dto, ipAddress);

      expect(mockQueue.add).toHaveBeenCalled();
      expect(result.status).toBe('queued');
    });
  });

  // ── getJobStatus ───────────────────────────────────────────────────────────

  describe('getJobStatus', () => {
    it('forwards verification outcomes in polling responses', async () => {
      const verificationSummary = {
        passedSteps: 1,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'warning', face: 'failed' },
        faceStatus: 'failed',
        faceSimilarity: null,
        gpsReason: 'OUT_OF_RANGE',
        failureReason: 'LOW_SIMILARITY',
      };
      mockQueue.getJob.mockResolvedValue({
        getState: jest.fn().mockResolvedValue('completed'),
        returnvalue: {
          status: 'pending',
          attendanceId: ATTENDANCE_ID,
          verificationSummary,
        },
      });
      const result = await service.getJobStatus('job-summary');
      expect(result.status).toBe('absent');
      expect(result.verificationSummary).toEqual(verificationSummary);
    });

    it('should return present status when job succeeds with present', async () => {
      mockQueue.getJob.mockResolvedValue({
        getState: jest.fn().mockResolvedValue('completed'),
        returnvalue: { status: 'present', attendanceId: ATTENDANCE_ID },
      });

      const res = await service.getJobStatus('job-present');
      expect(res.status).toBe('present');
      expect(res.attendanceStatus).toBe('present');
      expect(res.attendanceId).toBe(ATTENDANCE_ID);
    });

    it('should return late status when job succeeds with late', async () => {
      mockQueue.getJob.mockResolvedValue({
        getState: jest.fn().mockResolvedValue('completed'),
        returnvalue: { status: 'late', attendanceId: ATTENDANCE_ID },
      });

      const res = await service.getJobStatus('job-late');
      expect(res.status).toBe('late');
      expect(res.attendanceStatus).toBe('late');
      expect(res.attendanceId).toBe(ATTENDANCE_ID);
    });

    it('should return absent status when job fails or rejects', async () => {
      mockQueue.getJob.mockResolvedValue({
        getState: jest.fn().mockResolvedValue('completed'),
        returnvalue: { status: 'absent', failureReason: 'OUT_OF_RANGE' },
      });

      const res = await service.getJobStatus('job-absent');
      expect(res.status).toBe('absent');
      expect(res.failureReason).toBe('OUT_OF_RANGE');
    });

    it('should return failed status when job execution failed in worker', async () => {
      mockQueue.getJob.mockResolvedValue({
        getState: jest.fn().mockResolvedValue('failed'),
        failedReason: 'AI_SERVICE_DOWN',
      });

      const res = await service.getJobStatus('job-failed');
      expect(res.status).toBe('failed');
      expect(res.failureReason).toBe('AI_SERVICE_DOWN');
    });

    it('should return processing status when job is waiting/active', async () => {
      mockQueue.getJob.mockResolvedValue({
        getState: jest.fn().mockResolvedValue('active'),
      });

      const res = await service.getJobStatus('job-active');
      expect(res.status).toBe('processing');
    });

    it('should throw NotFoundException when job does not exist', async () => {
      mockQueue.getJob.mockResolvedValue(null);

      await expect(service.getJobStatus('job-not-found')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ── getSessionAttendance ───────────────────────────────────────────────────

  describe('getSessionAttendance', () => {
    const sampleSession = {
      sessionId: SESSION_ID,
      sessionDate: new Date('2025-03-01T00:00:00.000Z'),
      sessionStatus: 'completed',
      networkValidationEnabled: true,
      gpsValidationEnabled: true,
      faceValidationEnabled: true,
      schedule: {
        sectionId: SECTION_ID,
        dayOfWeek: 'Monday',
        startTime: new Date('1970-01-01T08:00:00.000Z'),
        endTime: new Date('1970-01-01T10:00:00.000Z'),
        room: { room: 'B4-101' },
        section: {
          lecturerId: LECTURER_ID,
          subject: { name: 'Intro to CS', code: 'CS101' },
        },
      },
    };

    it('should return session attendance roster with telemetry', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(sampleSession);
      mockPrisma.enrollment.findMany.mockResolvedValue([
        {
          enrollmentId: ENROLLMENT_ID,
          student: {
            userId: STUDENT_ID,
            username: '210001',
            fullName: 'Nguyen Van A',
            email: 'a@eiu.edu.vn',
            avatarUrl: null,
            studentProfile: { registeredAt: new Date() },
          },
          attendances: [
            {
              attendanceId: ATTENDANCE_ID,
              status: 'present',
              checkInMethod: 'SELF_CHECKIN',
              checkedInAt: new Date('2025-03-01T08:05:00.000Z'),
              note: null,
              updatedBy: null,
              updatedAt: null,
              attendanceDetails: [
                {
                  confidence: 0.95,
                  deviceInfo: 'Chrome/120',
                  ipAddress: '172.16.1.100',
                },
              ],
            },
          ],
        },
      ]);

      mockPrisma.$queryRaw.mockResolvedValue([
        { attendanceId: ATTENDANCE_ID, distanceMetres: 24.5 },
      ]);

      const result = await service.getSessionAttendance(
        SESSION_ID,
        {},
        LECTURER_ID,
        'lecturer',
      );

      expect(result.session.sessionId).toBe(SESSION_ID);
      expect(result.summary.totalStudents).toBe(1);
      expect(result.summary.presentCount).toBe(1);
      expect(result.students.length).toBe(1);
      expect(result.students[0].confidence).toBe(0.95);
      expect(result.students[0].ipAddress).toBe('172.16.1.100');
      expect(result.students[0].verificationSummary).toEqual({
        passedSteps: 3,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'passed', face: 'passed' },
        faceStatus: 'matched',
        faceSimilarity: 0.95,
        gpsReason: null,
        gpsDistanceMetres: 24.5,
        failureReason: null,
      });
    });

    it('should throw ForbiddenException if lecturer does not own the session', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(sampleSession);
      await expect(
        service.getSessionAttendance(SESSION_ID, {}, 'other-lec', 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if session does not exist', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue(null);
      await expect(
        service.getSessionAttendance(
          'missing-session',
          {},
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ── overrideSingleAttendance ───────────────────────────────────────────────

  describe('overrideSingleAttendance', () => {
    const sampleAttendance = {
      attendanceId: ATTENDANCE_ID,
      status: 'absent',
      sessionId: SESSION_ID,
      enrollmentId: ENROLLMENT_ID,
      enrollment: { studentId: STUDENT_ID },
      session: {
        schedule: {
          section: { lecturerId: LECTURER_ID },
        },
      },
    };

    it('should override attendance status and publish to Redis', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleAttendance);
      mockPrisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          attendance: {
            update: jest.fn().mockResolvedValue({
              attendanceId: ATTENDANCE_ID,
              status: 'present',
              updatedAt: new Date(),
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.overrideSingleAttendance(
        ATTENDANCE_ID,
        { status: 'present', reason: 'Medical certificate approved' },
        LECTURER_ID,
        'lecturer',
      );

      expect(result.attendanceId).toBe(ATTENDANCE_ID);
      expect(result.status).toBe('present');
      expect(mockRedis.publish).toHaveBeenCalled();
    });

    it('keeps old error tags and stores the manual reason separately in audit', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleAttendance);
      const update = jest.fn().mockResolvedValue({
        attendanceId: ATTENDANCE_ID,
        status: 'late',
        updatedAt: new Date(),
        note: '[AUTO] MASK_DETECTED | CHECKIN_EXPIRED',
      });
      const audit = jest.fn();
      mockPrisma.$transaction.mockImplementation(async (fn: any) =>
        fn({ attendance: { update }, auditLog: { create: audit } }),
      );
      await service.overrideSingleAttendance(
        ATTENDANCE_ID,
        { status: 'late', reason: 'Verified by lecturer' },
        LECTURER_ID,
        'lecturer',
      );
      expect(update.mock.calls[0][0].data).not.toHaveProperty('note');
      expect(update.mock.calls[0][0].data.status).toBe('late');
      expect(audit.mock.calls[0][0].data.payloadDetails.reason).toBe(
        'Verified by lecturer',
      );
      expect(JSON.parse(mockRedis.publish.mock.calls[0][1]).status).toBe(
        'late',
      );
    });

    it('should throw ForbiddenException if lecturer does not own the attendance session', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleAttendance);
      await expect(
        service.overrideSingleAttendance(
          ATTENDANCE_ID,
          { status: 'present', reason: 'Valid reason' },
          'other-lec',
          'lecturer',
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ── batchOverrideAttendance ────────────────────────────────────────────────

  describe('batchOverrideAttendance', () => {
    it('preserves tags for batch updates and audits each manual reason', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        schedule: {
          sectionId: SECTION_ID,
          section: { lecturerId: LECTURER_ID },
        },
      });
      const upsert = jest.fn().mockResolvedValue({
        attendanceId: ATTENDANCE_ID,
        status: 'excused',
        note: '[AUTO] CHECKIN_EXPIRED',
      });
      const audit = jest.fn();
      mockPrisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          enrollment: {
            findFirst: jest.fn().mockResolvedValue({
              enrollmentId: ENROLLMENT_ID,
              studentId: STUDENT_ID,
            }),
          },
          attendance: { upsert },
          auditLog: { create: audit },
        }),
      );
      await service.batchOverrideAttendance(
        SESSION_ID,
        {
          records: [
            {
              studentId: STUDENT_ID,
              status: 'excused',
              reason: 'Approved leave',
            },
          ],
        },
        LECTURER_ID,
        'lecturer',
      );
      expect(upsert.mock.calls[0][0].update).not.toHaveProperty('note');
      expect(upsert.mock.calls[0][0].create).not.toHaveProperty('note');
      expect(audit.mock.calls[0][0].data.payloadDetails.records[0].reason).toBe(
        'Approved leave',
      );
      expect(JSON.parse(mockRedis.publish.mock.calls[0][1]).status).toBe(
        'excused',
      );
    });

    it('should batch override multiple student records in transaction', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        schedule: {
          sectionId: SECTION_ID,
          section: { lecturerId: LECTURER_ID },
        },
      });

      mockPrisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          enrollment: {
            findFirst: jest.fn().mockResolvedValue({
              enrollmentId: ENROLLMENT_ID,
              studentId: STUDENT_ID,
            }),
          },
          attendance: {
            upsert: jest.fn().mockResolvedValue({
              attendanceId: ATTENDANCE_ID,
              status: 'excused',
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.batchOverrideAttendance(
        SESSION_ID,
        {
          records: [
            {
              studentId: STUDENT_ID,
              status: 'excused',
              reason: 'Official university event',
            },
          ],
        },
        LECTURER_ID,
        'lecturer',
      );

      expect(result.overridden).toBe(1);
      expect(result.failed).toEqual([]);
      expect(mockRedis.publish).toHaveBeenCalled();
    });
  });

  // ── updateSessionControls ──────────────────────────────────────────────────

  describe('updateSessionControls', () => {
    it('should update validation flags and log to auditLog', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'ongoing',
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
        schedule: {
          section: { lecturerId: LECTURER_ID },
        },
      });

      mockPrisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          classSession: {
            update: jest.fn().mockResolvedValue({
              sessionId: SESSION_ID,
              sessionStatus: 'ongoing',
              networkValidationEnabled: true,
              gpsValidationEnabled: false,
              faceValidationEnabled: true,
              updatedAt: new Date(),
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.updateSessionControls(
        SESSION_ID,
        { gpsValidationEnabled: false },
        LECTURER_ID,
        'lecturer',
      );

      expect(result.sessionId).toBe(SESSION_ID);
      expect(result.gpsValidationEnabled).toBe(false);
    });

    it('should throw BadRequestException if no fields are provided', async () => {
      await expect(
        service.updateSessionControls(SESSION_ID, {}, LECTURER_ID, 'lecturer'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if gracePeriodMinutes > maxLateMinutes', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'ongoing',
        schedule: {
          section: { lecturerId: LECTURER_ID },
        },
      });

      await expect(
        service.updateSessionControls(
          SESSION_ID,
          { gracePeriodMinutes: 30, maxLateMinutes: 15 },
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should update time windows successfully', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        sessionId: SESSION_ID,
        sessionStatus: 'ongoing',
        schedule: {
          section: { lecturerId: LECTURER_ID },
        },
      });

      mockPrisma.$transaction.mockImplementation(async (fn: any) =>
        fn({
          classSession: {
            update: jest.fn().mockResolvedValue({
              sessionId: SESSION_ID,
              sessionStatus: 'ongoing',
              networkValidationEnabled: true,
              gpsValidationEnabled: true,
              faceValidationEnabled: true,
              earlyBufferMinutes: 15,
              gracePeriodMinutes: 20,
              maxLateMinutes: 40,
              updatedAt: new Date(),
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.updateSessionControls(
        SESSION_ID,
        { earlyBufferMinutes: 15, gracePeriodMinutes: 20, maxLateMinutes: 40 },
        LECTURER_ID,
        'lecturer',
      );

      expect(result.earlyBufferMinutes).toBe(15);
      expect(result.gracePeriodMinutes).toBe(20);
      expect(result.maxLateMinutes).toBe(40);
    });
  });

  // ── getAttendanceImage ─────────────────────────────────────────────────────

  describe('getAttendanceImage', () => {
    const sampleRecord = {
      attendanceId: ATTENDANCE_ID,
      enrollment: {
        studentId: STUDENT_ID,
        section: {
          lecturerId: LECTURER_ID,
        },
      },
      attendanceDetails: [
        {
          imagePath: 'storage/attendance/CS101/2026-08-17/student-1_att-1.enc',
        },
      ],
    };

    it('should return decrypted image for student owner', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleRecord);
      mockAttendanceStorage.decryptAttendancePhoto.mockResolvedValue(
        Buffer.from('decrypted-image-bytes'),
      );

      const result = await service.getAttendanceImage(
        ATTENDANCE_ID,
        STUDENT_ID,
        'student',
      );

      expect(result.buffer.toString()).toBe('decrypted-image-bytes');
      expect(result.mimeType).toBe('image/jpeg');
      expect(mockAttendanceStorage.decryptAttendancePhoto).toHaveBeenCalledWith(
        sampleRecord.attendanceDetails[0].imagePath,
      );
    });

    it('should return decrypted image for section lecturer', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleRecord);
      mockAttendanceStorage.decryptAttendancePhoto.mockResolvedValue(
        Buffer.from('decrypted-image-bytes'),
      );

      const result = await service.getAttendanceImage(
        ATTENDANCE_ID,
        LECTURER_ID,
        'lecturer',
      );

      expect(result.buffer).toBeDefined();
    });

    it('should return decrypted image for admin', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleRecord);
      mockAttendanceStorage.decryptAttendancePhoto.mockResolvedValue(
        Buffer.from('decrypted-image-bytes'),
      );

      const result = await service.getAttendanceImage(
        ATTENDANCE_ID,
        'any-admin-id',
        'admin',
      );

      expect(result.buffer).toBeDefined();
    });

    it('should throw NotFoundException if attendance record does not exist', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(null);

      await expect(
        service.getAttendanceImage(ATTENDANCE_ID, STUDENT_ID, 'student'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if student is not the owner', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleRecord);

      await expect(
        service.getAttendanceImage(
          ATTENDANCE_ID,
          'other-student-id',
          'student',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if lecturer is not teaching the section', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(sampleRecord);

      await expect(
        service.getAttendanceImage(
          ATTENDANCE_ID,
          'other-lecturer-id',
          'lecturer',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if no image detail is associated', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue({
        ...sampleRecord,
        attendanceDetails: [],
      });

      await expect(
        service.getAttendanceImage(ATTENDANCE_ID, STUDENT_ID, 'student'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ── approveFaceReview & rejectFaceReview guards ───────────────────────────

  describe('face review state guards', () => {
    it('approveFaceReview should throw BadRequestException when record is not awaiting face review', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue({
        attendanceId: ATTENDANCE_ID,
        sessionId: SESSION_ID,
        session: { schedule: { section: { lecturerId: LECTURER_ID } } },
        enrollment: { student: { userId: STUDENT_ID } },
        note: '[MANUAL] Verified by lecturer', // Not PENDING_FACE_REVIEW
      });

      await expect(
        service.approveFaceReview(
          SESSION_ID,
          ATTENDANCE_ID,
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejectFaceReview should throw BadRequestException when record is not awaiting face review', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue({
        attendanceId: ATTENDANCE_ID,
        sessionId: SESSION_ID,
        session: { schedule: { section: { lecturerId: LECTURER_ID } } },
        enrollment: { student: { userId: STUDENT_ID } },
        note: null, // Not PENDING_FACE_REVIEW
      });

      await expect(
        service.rejectFaceReview(
          SESSION_ID,
          ATTENDANCE_ID,
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects approveFaceReview and rejectFaceReview when checkInMethod is MANUAL even if note retains PENDING_FACE_REVIEW', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue({
        attendanceId: ATTENDANCE_ID,
        sessionId: SESSION_ID,
        checkInMethod: 'MANUAL',
        session: { schedule: { section: { lecturerId: LECTURER_ID } } },
        enrollment: { student: { userId: STUDENT_ID } },
        note: '[AUTO] PENDING_FACE_REVIEW',
      });

      await expect(
        service.approveFaceReview(
          SESSION_ID,
          ATTENDANCE_ID,
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.rejectFaceReview(
          SESSION_ID,
          ATTENDANCE_ID,
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ── getStudentAttendanceHistory ──────────────────────────────────────────

  describe('getStudentAttendanceHistory', () => {
    it('should include note field when attendance has GPS warning', async () => {
      mockPrisma.attendance.findMany.mockResolvedValue([
        {
          attendanceId: ATTENDANCE_ID,
          status: 'present',
          note: '[AUTO] [WARNING] OUT_OF_RANGE',
          checkedInAt: new Date('2026-11-11T08:00:00Z'),
          updatedBy: null,
          session: {
            sessionDate: new Date('2026-11-11'),
            schedule: {
              section: {
                subject: { name: 'Capstone Project', code: 'CSE401' },
                semester: { semesterName: 'Fall 2026' },
              },
            },
          },
          attendanceDetails: [{ confidence: 0.95 }],
        },
      ]);

      const result = await service.getStudentAttendanceHistory(STUDENT_ID);
      expect(result).toHaveLength(1);
      expect(result[0].note).toBe('[AUTO] [WARNING] OUT_OF_RANGE');
      expect(result[0].subject_name).toBe('Capstone Project');
    });

    it('should map note as undefined when attendance note is null', async () => {
      mockPrisma.attendance.findMany.mockResolvedValue([
        {
          attendanceId: ATTENDANCE_ID,
          status: 'present',
          note: null,
          checkedInAt: new Date('2026-11-11T08:00:00Z'),
          updatedBy: null,
          session: {
            sessionDate: new Date('2026-11-11'),
            schedule: {
              section: {
                subject: { name: 'Capstone Project', code: 'CSE401' },
                semester: { semesterName: 'Fall 2026' },
              },
            },
          },
          attendanceDetails: [],
        },
      ]);

      const result = await service.getStudentAttendanceHistory(STUDENT_ID);
      expect(result).toHaveLength(1);
      expect(result[0].note).toBeUndefined();
    });
  });

  // ── getPendingFaceReviews ────────────────────────────────────────────────

  describe('getPendingFaceReviews', () => {
    it('should return pending reviews with hasOriginalFace and hasCheckInPhoto', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        schedule: { section: { lecturerId: LECTURER_ID } },
      });
      mockPrisma.attendance.findMany.mockResolvedValue([
        {
          attendanceId: ATTENDANCE_ID,
          sessionId: SESSION_ID,
          status: 'present',
          note: '[AUTO] PENDING_FACE_REVIEW',
          checkedInAt: new Date('2026-11-11T08:15:00Z'),
          enrollment: {
            student: {
              userId: STUDENT_ID,
              fullName: 'Nguyen Van A',
              username: '210001',
            },
          },
          attendanceDetails: [{ capturedAt: new Date('2026-11-11T08:15:00Z') }],
        },
      ]);
      mockPrisma.$queryRaw.mockResolvedValue([{ studentId: STUDENT_ID }]);

      const result = await service.getPendingFaceReviews(
        SESSION_ID,
        LECTURER_ID,
        'lecturer',
      );
      expect(result).toHaveLength(1);
      expect(result[0].attendanceId).toBe(ATTENDANCE_ID);
      expect(result[0].studentCode).toBe('210001');
      expect(result[0].hasOriginalFace).toBe(true);
      expect(result[0].hasCheckInPhoto).toBe(true);
      expect(mockPrisma.attendance.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            sessionId: SESSION_ID,
            checkInMethod: 'SELF_CHECKIN',
          }),
        }),
      );
    });

    it('should return hasOriginalFace=false when student has no face embedding', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        schedule: { section: { lecturerId: LECTURER_ID } },
      });
      mockPrisma.attendance.findMany.mockResolvedValue([
        {
          attendanceId: ATTENDANCE_ID,
          sessionId: SESSION_ID,
          status: 'present',
          note: '[AUTO] PENDING_FACE_REVIEW',
          checkedInAt: new Date('2026-11-11T08:15:00Z'),
          enrollment: {
            student: {
              userId: STUDENT_ID,
              fullName: 'Nguyen Van A',
              username: '210001',
            },
          },
          attendanceDetails: [],
        },
      ]);
      mockPrisma.$queryRaw.mockResolvedValue([]);

      const result = await service.getPendingFaceReviews(
        SESSION_ID,
        LECTURER_ID,
        'lecturer',
      );
      expect(result).toHaveLength(1);
      expect(result[0].hasOriginalFace).toBe(false);
      expect(result[0].hasCheckInPhoto).toBe(false);
    });

    it('should throw ForbiddenException if lecturer does not own the session', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValue({
        schedule: { section: { lecturerId: 'other-lecturer' } },
      });

      await expect(
        service.getPendingFaceReviews(SESSION_ID, LECTURER_ID, 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ── approveFaceReview & rejectFaceReview ─────────────────────────────────

  describe('approveFaceReview & rejectFaceReview', () => {
    it('should transition pending/absent attendance to present on approveFaceReview', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue({
        attendanceId: ATTENDANCE_ID,
        sessionId: SESSION_ID,
        status: 'pending',
        note: '[AUTO] PENDING_FACE_REVIEW',
        session: {
          faceValidationEnabled: true,
          gpsValidationEnabled: true,
          ipValidationEnabled: true,
          schedule: { section: { lecturerId: LECTURER_ID } },
        },
        enrollment: { student: { userId: STUDENT_ID } },
        attendanceDetails: [
          {
            imagePath: 'encrypted/photo.bin',
            confidenceScore: 0.91,
            gpsDistanceMetres: 19.5,
          },
        ],
      });
      mockAttendanceStorage.decryptAttendancePhoto.mockResolvedValue(
        Buffer.from('fake-jpeg'),
      );
      (service as any).aiClient = {
        verifyFace: jest.fn().mockResolvedValue({
          embedding: new Array(512).fill(0.1),
        }),
      };
      mockPrisma.attendance.update.mockResolvedValue({});

      const result = await service.approveFaceReview(
        SESSION_ID,
        ATTENDANCE_ID,
        LECTURER_ID,
        'lecturer',
      );
      expect(result).toMatchObject({
        success: true,
        attendanceId: ATTENDANCE_ID,
        newStatus: 'present',
      });
      expect(mockPrisma.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { attendanceId: ATTENDANCE_ID },
          data: expect.objectContaining({
            note: '[AUTO] FACE_APPROVED',
            status: 'present',
            verificationSummary: expect.objectContaining({
              faceStatus: 'approved',
              passedSteps: 3,
              totalSteps: 3,
            }),
          }),
        }),
      );
    });

    it('should preserve gpsDistanceMetres and confidenceScore on rejectFaceReview', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue({
        attendanceId: ATTENDANCE_ID,
        sessionId: SESSION_ID,
        status: 'present',
        checkInMethod: 'SELF_CHECKIN',
        note: '[AUTO] PENDING_FACE_REVIEW | OUT_OF_RANGE (19.5m)',
        session: {
          faceValidationEnabled: true,
          gpsValidationEnabled: true,
          ipValidationEnabled: true,
          schedule: { section: { lecturerId: LECTURER_ID } },
        },
        enrollment: { student: { userId: STUDENT_ID } },
        attendanceDetails: [
          {
            confidenceScore: 0.55,
          },
        ],
      });
      mockPrisma.attendance.update.mockResolvedValue({});

      const result = await service.rejectFaceReview(
        SESSION_ID,
        ATTENDANCE_ID,
        LECTURER_ID,
        'lecturer',
      );
      expect(result).toMatchObject({
        success: true,
        attendanceId: ATTENDANCE_ID,
        newStatus: 'absent',
      });
      expect(mockPrisma.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { attendanceId: ATTENDANCE_ID },
          data: expect.objectContaining({
            status: 'absent',
            note: '[AUTO] FACE_REJECTED | OUT_OF_RANGE (19.5m)',
            verificationSummary: expect.objectContaining({
              faceStatus: 'rejected',
              gpsDistanceMetres: 19.5,
              failureReason: 'FACE_REJECTED',
            }),
          }),
        }),
      );
    });
  });
});
