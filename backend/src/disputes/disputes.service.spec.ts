import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DisputesService } from './disputes.service';

describe('DisputesService', () => {
  let service: DisputesService;
  let mockPrisma: any;

  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';
  const OTHER_STUDENT_ID = '01950000-0000-7000-8000-000000000002';
  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const OTHER_LECTURER_ID = '01950000-0000-7000-8000-000000000011';
  const ADMIN_ID = '01950000-0000-7000-8000-000000000099';
  const ATTENDANCE_ID = '01950000-0000-7000-8000-000000000100';
  const DISPUTE_ID = '01950000-0000-7000-8000-000000000200';
  const SESSION_ID = '01950000-0000-7000-8000-000000000300';

  const sampleDisputeRecord = (overrides: Record<string, any> = {}) => ({
    disputeId: DISPUTE_ID,
    attendanceId: ATTENDANCE_ID,
    reason: 'GPS bị lệch trong tòa nhà B3',
    evidenceImagePath: '/evidence/img1.jpg',
    status: 'pending',
    lecturerNote: null,
    createdAt: new Date('2026-10-20T01:30:00.000Z'),
    attendance: {
      status: 'absent',
      session: {
        sessionId: SESSION_ID,
        sessionDate: new Date('2026-10-20T00:00:00.000Z'),
      },
      enrollment: {
        studentId: STUDENT_ID,
        student: {
          userId: STUDENT_ID,
          username: 'SV001',
          fullName: 'Nguyen Van A',
        },
        section: {
          lecturerId: LECTURER_ID,
          subject: {
            code: 'CS101',
            name: 'Software Engineering',
          },
        },
      },
    },
    ...overrides,
  });

  beforeEach(() => {
    mockPrisma = {
      attendanceDispute: {
        findMany: jest.fn().mockResolvedValue([sampleDisputeRecord()]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      attendance: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(async (arg: any) => {
        if (Array.isArray(arg)) {
          return Promise.all(arg);
        }
        return arg(mockPrisma);
      }),
    };

    service = new DisputesService(mockPrisma);
  });

  describe('findAll — pagination, status filters, and role scoping', () => {
    it('should scope queries by role (admin=all, lecturer=own sections, student=own enrollments)', async () => {
      // Admin: unrestricted
      const adminRes = await service.findAll(
        { page: 1, limit: 10, status: 'all' },
        ADMIN_ID,
        'admin',
      );
      expect(adminRes.data).toHaveLength(1);
      expect(adminRes.meta).toEqual({
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
      expect(mockPrisma.attendanceDispute.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );

      // Lecturer: scoped by section.lecturerId
      await service.findAll(
        { page: 0, limit: 500, status: 'PENDING' },
        LECTURER_ID,
        'lecturer',
      );
      expect(mockPrisma.attendanceDispute.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 100, // clamped to max 100
          where: {
            status: 'pending',
            attendance: {
              enrollment: {
                section: { lecturerId: LECTURER_ID },
              },
            },
          },
        }),
      );

      // Student: scoped by enrollment.studentId
      await service.findAll({ status: 'approved' }, STUDENT_ID, 'student');
      expect(mockPrisma.attendanceDispute.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            status: 'approved',
            attendance: {
              enrollment: {
                studentId: STUDENT_ID,
              },
            },
          },
        }),
      );
    });

    it('should map originalStatus as late when attendance.status is late', async () => {
      mockPrisma.attendanceDispute.findMany.mockResolvedValueOnce([
        sampleDisputeRecord({
          attendance: {
            ...sampleDisputeRecord().attendance,
            status: 'late',
          },
        }),
      ]);

      const res = await service.findAll({}, STUDENT_ID, 'student');
      expect(res.data[0].originalStatus).toBe('late');
      expect(res.data[0].sessionDate).toBe('2026-10-20');
    });
  });

  describe('createDispute — validation, IDOR guard, conflict & transaction', () => {
    it('should throw BadRequestException if attendanceId or reason is missing/blank', async () => {
      await expect(
        service.createDispute(
          { attendanceId: '', reason: 'Valid' },
          STUDENT_ID,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.createDispute(
          { attendanceId: ATTENDANCE_ID, reason: '   ' },
          STUDENT_ID,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if attendance record does not exist', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(null);

      await expect(
        service.createDispute(
          { attendanceId: ATTENDANCE_ID, reason: 'Camera error' },
          STUDENT_ID,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if student attempts to dispute another student attendance (IDOR)', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(
        sampleDisputeRecord().attendance,
      );

      await expect(
        service.createDispute(
          { attendanceId: ATTENDANCE_ID, reason: 'Camera error' },
          OTHER_STUDENT_ID,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ConflictException if a pending dispute already exists for the attendance record', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(
        sampleDisputeRecord().attendance,
      );
      mockPrisma.attendanceDispute.findFirst.mockResolvedValue({
        disputeId: DISPUTE_ID,
      });

      await expect(
        service.createDispute(
          { attendanceId: ATTENDANCE_ID, reason: 'Duplicate dispute' },
          STUDENT_ID,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should create dispute and write DISPUTE_SUBMIT audit log inside transaction', async () => {
      mockPrisma.attendance.findUnique.mockResolvedValue(
        sampleDisputeRecord().attendance,
      );
      mockPrisma.attendanceDispute.findFirst.mockResolvedValue(null);
      mockPrisma.attendanceDispute.create.mockResolvedValue(
        sampleDisputeRecord(),
      );

      const created = await service.createDispute(
        {
          attendanceId: ATTENDANCE_ID,
          reason: '  GPS bị lệch trong tòa nhà B3  ',
          evidenceImagePath: '/evidence/img1.jpg',
        },
        STUDENT_ID,
      );

      expect(created.disputeId).toBe(DISPUTE_ID);
      expect(mockPrisma.attendanceDispute.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            attendanceId: ATTENDANCE_ID,
            reason: 'GPS bị lệch trong tòa nhà B3',
            status: 'pending',
          }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: STUDENT_ID,
            actionType: 'DISPUTE_SUBMIT',
          }),
        }),
      );
    });
  });

  describe('resolveDispute — validation, IDOR guard, attendance status update & audit log', () => {
    it('should throw BadRequestException if status is neither APPROVED nor REJECTED', async () => {
      await expect(
        service.resolveDispute(
          DISPUTE_ID,
          { status: 'pending' },
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if dispute does not exist', async () => {
      mockPrisma.attendanceDispute.findUnique.mockResolvedValue(null);

      await expect(
        service.resolveDispute(
          DISPUTE_ID,
          { status: 'approved' },
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if lecturer does not own the section (IDOR)', async () => {
      mockPrisma.attendanceDispute.findUnique.mockResolvedValue(
        sampleDisputeRecord(),
      );

      await expect(
        service.resolveDispute(
          DISPUTE_ID,
          { status: 'approved' },
          OTHER_LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should approve dispute, update attendance status to excused, and log DISPUTE_RESOLVE', async () => {
      mockPrisma.attendanceDispute.findUnique.mockResolvedValue(
        sampleDisputeRecord(),
      );
      mockPrisma.attendanceDispute.update.mockResolvedValue(
        sampleDisputeRecord({
          status: 'approved',
          lecturerNote: 'Đã chấp thuận khiếu nại chuyên cần.',
        }),
      );

      const res = await service.resolveDispute(
        DISPUTE_ID,
        { status: 'APPROVED' },
        LECTURER_ID,
        'lecturer',
      );

      expect(res.status).toBe('approved');
      expect(mockPrisma.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { attendanceId: ATTENDANCE_ID },
          data: expect.objectContaining({
            status: 'excused',
            updatedBy: LECTURER_ID,
          }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: LECTURER_ID,
            actionType: 'DISPUTE_RESOLVE',
          }),
        }),
      );
    });

    it('should reject dispute without modifying attendance status and allow admin override', async () => {
      mockPrisma.attendanceDispute.findUnique.mockResolvedValue(
        sampleDisputeRecord(),
      );
      mockPrisma.attendanceDispute.update.mockResolvedValue(
        sampleDisputeRecord({
          status: 'rejected',
          lecturerNote: 'Không đủ minh chứng',
        }),
      );

      const res = await service.resolveDispute(
        DISPUTE_ID,
        { status: 'rejected', lecturerNote: 'Không đủ minh chứng' },
        ADMIN_ID,
        'admin',
      );

      expect(res.status).toBe('rejected');
      expect(res.lecturerNote).toBe('Không đủ minh chứng');
      expect(mockPrisma.attendance.update).not.toHaveBeenCalled();
    });
  });
});
