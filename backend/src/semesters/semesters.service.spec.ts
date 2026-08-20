import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { SemestersService } from './semesters.service';
import { CreateSemesterDto } from './dto/create-semester.dto';
import { UpdateSemesterStatusDto } from './dto/update-semester-status.dto';

const mockPrisma = {
  semester: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    delete: jest.fn(),
  },
  classSection: {
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

describe('SemestersService', () => {
  let service: SemestersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SemestersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<SemestersService>(SemestersService);
    jest.clearAllMocks();
  });

  // ── createSemester ──────────────────────────────────────────────────────────

  describe('createSemester', () => {
    const dto: CreateSemesterDto = {
      semesterName: 'HK1 2027-2028',
      semesterStartDate: '2027-09-01',
      semesterEndDate: '2028-01-15',
      isActive: false,
    };

    it('should create semester successfully', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          semester: {
            create: jest.fn().mockResolvedValue({
              semesterId: 'sem-uuid',
              ...dto,
              semesterStartDate: new Date('2027-09-01'),
              semesterEndDate: new Date('2028-01-15'),
              code: null,
              createdAt: null,
              updatedAt: null,
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.createSemester(dto, 'admin-uuid');
      expect(result.semesterName).toBe('HK1 2027-2028');
      expect(result.status).toBe('upcoming');
    });

    it('should throw BadRequestException when end <= start', async () => {
      await expect(
        service.createSemester(
          {
            ...dto,
            semesterStartDate: '2026-01-15',
            semesterEndDate: '2025-09-01',
          },
          'admin-uuid',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for equal dates', async () => {
      await expect(
        service.createSemester(
          {
            ...dto,
            semesterStartDate: '2025-09-01',
            semesterEndDate: '2025-09-01',
          },
          'admin-uuid',
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ── updateSemesterStatus (atomic single-active) ─────────────────────────────

  describe('updateSemesterStatus', () => {
    const semesterId = 'sem-uuid-1';
    const adminId = 'admin-uuid';

    it('should atomically deactivate other semesters when activating', async () => {
      mockPrisma.semester.findUnique.mockResolvedValue({
        semesterId,
        semesterName: 'HK1',
        isActive: false,
        semesterStartDate: new Date('2025-09-01'),
        semesterEndDate: new Date('2026-01-15'),
        code: null,
        createdAt: null,
        updatedAt: null,
      });

      const futureEnd = new Date();
      futureEnd.setMonth(futureEnd.getMonth() + 3);

      const txUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
      const txUpdate = jest.fn().mockResolvedValue({
        semesterId,
        semesterName: 'HK1',
        isActive: true,
        semesterStartDate: new Date('2025-09-01'),
        semesterEndDate: futureEnd,
        code: null,
        createdAt: null,
        updatedAt: null,
      });

      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          semester: { updateMany: txUpdateMany, update: txUpdate },
          auditLog: { create: jest.fn() },
        }),
      );

      const dto: UpdateSemesterStatusDto = { isActive: true };
      const result = await service.updateSemesterStatus(
        semesterId,
        dto,
        adminId,
      );

      expect(txUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isActive: true, NOT: { semesterId } },
        }),
      );
      expect(result.isActive).toBe(true);
      expect(result.status).toBe('active');
    });

    it('should NOT call updateMany when deactivating', async () => {
      mockPrisma.semester.findUnique.mockResolvedValue({
        semesterId,
        semesterName: 'HK1',
        isActive: true,
        semesterStartDate: new Date('2025-09-01'),
        semesterEndDate: new Date('2026-01-15'),
        code: null,
        createdAt: null,
        updatedAt: null,
      });

      const txUpdateMany = jest.fn();
      const txUpdate = jest.fn().mockResolvedValue({
        semesterId,
        semesterName: 'HK1',
        isActive: false,
        semesterStartDate: new Date('2025-09-01'),
        semesterEndDate: new Date('2026-01-15'),
        code: null,
        createdAt: null,
        updatedAt: null,
      });

      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          semester: { updateMany: txUpdateMany, update: txUpdate },
          auditLog: { create: jest.fn() },
        }),
      );

      const dto: UpdateSemesterStatusDto = { isActive: false };
      await service.updateSemesterStatus(semesterId, dto, adminId);

      // updateMany should NOT be called when isActive = false
      expect(txUpdateMany).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when semester not found', async () => {
      mockPrisma.semester.findUnique.mockResolvedValue(null);
      await expect(
        service.updateSemesterStatus('missing', { isActive: true }, adminId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ── deleteSemester ──────────────────────────────────────────────────────────

  describe('deleteSemester', () => {
    it('should throw ConflictException when referenced by class_section', async () => {
      mockPrisma.semester.findUnique.mockResolvedValue({
        semesterId: 'sem-1',
        semesterName: 'HK1',
      });
      mockPrisma.classSection.count.mockResolvedValue(3);

      await expect(
        service.deleteSemester('sem-1', 'admin-uuid'),
      ).rejects.toThrow(ConflictException);
    });

    it('should delete semester when no class sections exist', async () => {
      mockPrisma.semester.findUnique.mockResolvedValue({
        semesterId: 'sem-1',
        semesterName: 'HK1',
      });
      mockPrisma.classSection.count.mockResolvedValue(0);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          semester: { delete: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.deleteSemester('sem-1', 'admin-uuid');
      expect(result.deletedSemesterId).toBe('sem-1');
    });
  });

  // ── computeStatus ───────────────────────────────────────────────────────────

  describe('status computation', () => {
    it('should return "active" when isActive=true and within date range', async () => {
      const start = new Date();
      start.setMonth(start.getMonth() - 1);
      const end = new Date();
      end.setMonth(end.getMonth() + 1);

      mockPrisma.semester.findUnique.mockResolvedValue({
        semesterId: 's1',
        semesterName: 'HK1',
        isActive: true,
        semesterStartDate: start,
        semesterEndDate: end,
        code: null,
        createdAt: null,
        updatedAt: null,
      });
      const result = await service.getSemesterById('s1');
      expect(result.status).toBe('active');
    });

    it('should return "closed" when endDate is in the past even if isActive=true', async () => {
      mockPrisma.semester.findUnique.mockResolvedValue({
        semesterId: 's2',
        semesterName: 'HK2',
        isActive: true,
        semesterStartDate: new Date('2020-01-01'),
        semesterEndDate: new Date('2020-06-30'),
        code: null,
        createdAt: null,
        updatedAt: null,
      });
      const result = await service.getSemesterById('s2');
      expect(result.status).toBe('closed');
    });
  });
});
