import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { PasswordService } from './password.service';
import { UsersService } from './users.service';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockRole = { roleId: 'role-uuid-student', roleName: 'student' };
const mockUser = {
  userId: 'user-uuid-001',
  username: 'stu_001',
  email: 'stu001@uni.edu.vn',
  fullName: 'Student One',
  roleId: mockRole.roleId,
  role: mockRole,
  avatarUrl: null,
  isActive: true,
  mustChangePassword: false,
  passwordChangedAt: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  createdBy: null,
  updatedBy: null,
};

const prismaMock = {
  $transaction: jest.fn(),
  user: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  role: { findUnique: jest.fn() },
  studentProfile: { create: jest.fn() },
  lecturerProfile: { create: jest.fn(), upsert: jest.fn() },
  auditLog: { create: jest.fn() },
  classSection: { count: jest.fn() },
  enrollment: { count: jest.fn() },
};

const redisMock = { del: jest.fn() };

const passwordsMock = {
  generateTemporaryPassword: jest.fn().mockReturnValue('TempP@ss1!xY'),
  hashPassword: jest.fn().mockResolvedValue('$2b$10$hashed'),
};

// ── Test Suite ────────────────────────────────────────────────────────────────

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: RedisService, useValue: redisMock },
        { provide: PasswordService, useValue: passwordsMock },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  // ─── createUser ────────────────────────────────────────────────────────────

  describe('createUser', () => {
    it('should create a student user with StudentProfile inside a transaction', async () => {
      // Simulate prisma.$transaction executing the callback
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.role.findUnique.mockResolvedValueOnce(mockRole);
        prismaMock.user.create.mockResolvedValueOnce(mockUser);
        prismaMock.studentProfile.create.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      const result = await service.createUser(
        {
          username: 'stu_001',
          email: 'stu001@uni.edu.vn',
          fullName: 'Student One',
          roleName: 'student',
        },
        'admin-uuid',
      );

      expect(prismaMock.studentProfile.create).toHaveBeenCalledWith({
        data: { studentId: mockUser.userId },
      });
      expect(result.mustChangePassword).toBe(false); // no auto-gen since mock user has false
      expect(result.temporaryPassword).toBeDefined(); // auto-generated because no password supplied
    });

    it('should create a lecturer user with LecturerProfile', async () => {
      const lecturerRole = {
        roleId: 'role-uuid-lecturer',
        roleName: 'lecturer',
      };
      const lecturerUser = {
        ...mockUser,
        userId: 'lec-uuid-001',
        roleId: lecturerRole.roleId,
        role: lecturerRole,
      };

      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.role.findUnique.mockResolvedValueOnce(lecturerRole);
        prismaMock.user.create.mockResolvedValueOnce(lecturerUser);
        prismaMock.lecturerProfile.create.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      await service.createUser(
        {
          username: 'lec_nguyen',
          email: 'lec@uni.edu.vn',
          fullName: 'Lecturer Nguyen',
          roleName: 'lecturer',
          department: 'CS',
        },
        'admin-uuid',
      );

      expect(prismaMock.lecturerProfile.create).toHaveBeenCalledWith({
        data: { lecturerId: lecturerUser.userId, department: 'CS' },
      });
      expect(prismaMock.studentProfile.create).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException if role does not exist', async () => {
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.role.findUnique.mockResolvedValueOnce(null);
        return fn(prismaMock);
      });

      await expect(
        service.createUser(
          {
            username: 'x',
            email: 'x@y.com',
            fullName: 'X',
            roleName: 'student',
          },
          'admin-uuid',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException on duplicate username/email (P2002)', async () => {
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.role.findUnique.mockResolvedValueOnce(mockRole);
        prismaMock.user.create.mockRejectedValueOnce({
          code: 'P2002',
          meta: { target: ['username'] },
        });
        return fn(prismaMock);
      });

      await expect(
        service.createUser(
          {
            username: 'stu_001',
            email: 'stu001@uni.edu.vn',
            fullName: 'Student One',
            roleName: 'student',
          },
          'admin-uuid',
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should NOT include temporaryPassword when caller supplies a password', async () => {
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.role.findUnique.mockResolvedValueOnce(mockRole);
        prismaMock.user.create.mockResolvedValueOnce({
          ...mockUser,
          mustChangePassword: false,
        });
        prismaMock.studentProfile.create.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      const result = await service.createUser(
        {
          username: 'stu_001',
          email: 'stu001@uni.edu.vn',
          fullName: 'Student One',
          roleName: 'student',
          password: 'MyP@ss1!',
        },
        'admin-uuid',
      );

      expect(result.temporaryPassword).toBeUndefined();
    });
  });

  // ─── updateUserStatus ──────────────────────────────────────────────────────

  describe('updateUserStatus', () => {
    it('should purge Redis RT session when deactivating', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(mockUser);
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.user.update.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      await service.updateUserStatus(
        mockUser.userId,
        { isActive: false },
        'admin-uuid',
      );

      expect(redisMock.del).toHaveBeenCalledWith(
        `rt_fingerprint:${mockUser.userId}`,
      );
    });

    it('should NOT call redis.del when reactivating', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(mockUser);
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.user.update.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      await service.updateUserStatus(
        mockUser.userId,
        { isActive: true },
        'admin-uuid',
      );

      expect(redisMock.del).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException for unknown user', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.updateUserStatus(
          'unknown-uuid',
          { isActive: false },
          'admin-uuid',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── adminResetPassword ────────────────────────────────────────────────────

  describe('adminResetPassword', () => {
    it('should reset password and purge Redis RT session', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(mockUser);
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.user.update.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      const result = await service.adminResetPassword(
        mockUser.userId,
        {},
        'admin-uuid',
      );

      expect(redisMock.del).toHaveBeenCalledWith(
        `rt_fingerprint:${mockUser.userId}`,
      );
      expect(result.mustChangePassword).toBe(true);
      expect(result.temporaryPassword).toBeDefined(); // auto-generated
    });

    it('should NOT include temporaryPassword when caller supplies newPassword', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce(mockUser);
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.user.update.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      const result = await service.adminResetPassword(
        mockUser.userId,
        { newPassword: 'MyNewP@ss1!' },
        'admin-uuid',
      );

      expect(result.temporaryPassword).toBeUndefined();
    });
  });

  // ─── deleteUser ────────────────────────────────────────────────────────────

  describe('deleteUser', () => {
    it('should block deletion of a lecturer with active class sections', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({
        ...mockUser,
        role: { roleName: 'lecturer' },
      });
      prismaMock.classSection.count.mockResolvedValueOnce(3);

      await expect(
        service.deleteUser(mockUser.userId, 'admin-uuid'),
      ).rejects.toThrow(ConflictException);
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('should block deletion of a student with enrollment history', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({
        ...mockUser,
        role: { roleName: 'student' },
      });
      prismaMock.enrollment.count.mockResolvedValueOnce(2);

      await expect(
        service.deleteUser(mockUser.userId, 'admin-uuid'),
      ).rejects.toThrow(ConflictException);
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('should proceed with deletion when no academic history exists', async () => {
      prismaMock.user.findUnique.mockResolvedValueOnce({
        ...mockUser,
        role: { roleName: 'student' },
      });
      prismaMock.enrollment.count.mockResolvedValueOnce(0);
      prismaMock.$transaction.mockImplementation(async (fn: any) => {
        prismaMock.user.delete.mockResolvedValueOnce({});
        prismaMock.auditLog.create.mockResolvedValueOnce({});
        return fn(prismaMock);
      });

      const result = await service.deleteUser(mockUser.userId, 'admin-uuid');

      expect(result.deletedUserId).toBe(mockUser.userId);
      expect(redisMock.del).toHaveBeenCalledWith(
        `rt_fingerprint:${mockUser.userId}`,
      );
    });
  });
});
