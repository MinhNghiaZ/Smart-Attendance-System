import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { PasswordService } from './password.service';
import { StudentAccountsService } from './student-accounts.service';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockSection = {
  sectionId: 'section-uuid-001',
  lecturerId: 'lec-uuid-001',
};
const mockStudentRole = { roleId: 'role-uuid-student', roleName: 'student' };
const mockStudent = {
  userId: 'stu-uuid-001',
  username: 'stu_test',
  email: 'stu@uni.edu.vn',
  fullName: 'Student Test',
  roleId: mockStudentRole.roleId,
  role: mockStudentRole,
  isActive: true,
  mustChangePassword: true,
  passwordChangedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  avatarUrl: null,
  createdBy: null,
  updatedBy: null,
};

const prismaMock = {
  $transaction: jest.fn(),
  classSection: { findUnique: jest.fn() },
  role: { findUnique: jest.fn() },
  user: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
  studentProfile: { create: jest.fn() },
  enrollment: { create: jest.fn(), findFirst: jest.fn() },
  auditLog: { create: jest.fn() },
};

const redisMock = { del: jest.fn() };

const passwordsMock = {
  generateTemporaryPassword: jest.fn().mockReturnValue('TempP@ss1!xY'),
  hashPassword: jest.fn().mockResolvedValue('$2b$10$hashed'),
};

// ── Test Suite ────────────────────────────────────────────────────────────────

describe('StudentAccountsService', () => {
  let service: StudentAccountsService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StudentAccountsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: RedisService, useValue: redisMock },
        { provide: PasswordService, useValue: passwordsMock },
      ],
    }).compile();

    service = module.get<StudentAccountsService>(StudentAccountsService);
  });

  // ─── createStudentAccount ──────────────────────────────────────────────────

  describe('createStudentAccount', () => {
    it('should create user, StudentProfile, and Enrollment atomically', async () => {
      prismaMock.classSection.findUnique.mockResolvedValueOnce(mockSection);
      prismaMock.role.findUnique.mockResolvedValueOnce(mockStudentRole);
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.user.create.mockResolvedValueOnce(mockStudent);
        prismaMock.studentProfile.create.mockResolvedValueOnce({});
        prismaMock.enrollment.create.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      const result = await service.createStudentAccount(
        {
          username: 'stu_test',
          email: 'stu@uni.edu.vn',
          fullName: 'Student Test',
          sectionId: mockSection.sectionId,
        },
        'lec-uuid-001',
      );

      expect(prismaMock.studentProfile.create).toHaveBeenCalledWith({
        data: { studentId: mockStudent.userId },
      });
      expect(prismaMock.enrollment.create).toHaveBeenCalledWith({
        data: {
          studentId: mockStudent.userId,
          sectionId: mockSection.sectionId,
        },
      });
      expect(result.temporaryPassword).toBeDefined();
      expect(result.mustChangePassword).toBe(true);
    });

    it('should throw ForbiddenException if section is not found', async () => {
      prismaMock.classSection.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.createStudentAccount(
          {
            username: 'x',
            email: 'x@y.com',
            fullName: 'X',
            sectionId: 'bad-uuid',
          },
          'lec-uuid-001',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if lecturer does not own the section', async () => {
      prismaMock.classSection.findUnique.mockResolvedValueOnce({
        ...mockSection,
        lecturerId: 'other-lec-uuid',
      });

      await expect(
        service.createStudentAccount(
          {
            username: 'x',
            email: 'x@y.com',
            fullName: 'X',
            sectionId: mockSection.sectionId,
          },
          'lec-uuid-001',
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── resetStudentPassword ──────────────────────────────────────────────────

  describe('resetStudentPassword', () => {
    it('should reset password, set mustChangePassword, and purge Redis RT session', async () => {
      prismaMock.enrollment.findFirst.mockResolvedValueOnce({
        enrollmentId: 'enroll-001',
      });
      prismaMock.user.findUnique.mockResolvedValueOnce(mockStudent);
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.user.update.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      const result = await service.resetStudentPassword(
        mockStudent.userId,
        'lec-uuid-001',
      );

      expect(redisMock.del).toHaveBeenCalledWith(
        `rt_fingerprint:${mockStudent.userId}`,
      );
      expect(result.mustChangePassword).toBe(true);
      expect(result.temporaryPassword).toBeDefined();
    });

    it("should throw ForbiddenException when student is not in any of lecturer's sections", async () => {
      prismaMock.enrollment.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.resetStudentPassword('stu-uuid-999', 'lec-uuid-001'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when student record not found', async () => {
      prismaMock.enrollment.findFirst.mockResolvedValueOnce({
        enrollmentId: 'enroll-001',
      });
      prismaMock.user.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.resetStudentPassword('ghost-uuid', 'lec-uuid-001'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if target user is not a student', async () => {
      prismaMock.enrollment.findFirst.mockResolvedValueOnce({
        enrollmentId: 'enroll-001',
      });
      prismaMock.user.findUnique.mockResolvedValueOnce({
        ...mockStudent,
        role: { roleName: 'lecturer' },
      });

      await expect(
        service.resetStudentPassword('lec-uuid-002', 'lec-uuid-001'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
