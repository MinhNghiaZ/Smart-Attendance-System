import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AttendanceService } from './attendance.service';
import { ATTENDANCE_QUEUE_NAME } from './constants/attendance-queue.constants';

const mockPrisma = {
  classSession: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  attendance: {
    findUnique: jest.fn(),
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
};

const mockQueue = {
  add: jest.fn(),
  getJob: jest.fn(),
};

const mockRedis = {
  publish: jest.fn().mockResolvedValue(1),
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
      ],
    }).compile();

    service = module.get<AttendanceService>(AttendanceService);
    jest.clearAllMocks();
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
        service.getSessionAttendance('missing-session', {}, LECTURER_ID, 'lecturer'),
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
  });
});
