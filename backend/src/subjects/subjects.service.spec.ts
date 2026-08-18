import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { SubjectsService } from './subjects.service';
import { CreateSubjectDto } from './dto/create-subject.dto';

const mockPrisma = {
  subject: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  classSection: {
    count: jest.fn(),
  },
  $transaction: jest.fn(),
};

describe('SubjectsService', () => {
  let service: SubjectsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubjectsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<SubjectsService>(SubjectsService);
    jest.clearAllMocks();
  });

  // ── createSubject ───────────────────────────────────────────────────────────

  describe('createSubject', () => {
    const dto: CreateSubjectDto = {
      code: 'CS101',
      name: 'Introduction to Programming',
      credit: 3,
      isActive: true,
    };

    it('should create subject successfully', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: {
            create: jest.fn().mockResolvedValue({
              subjectId: 'sub-uuid',
              ...dto,
              description: null,
              createdAt: null,
              updatedAt: null,
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.createSubject(dto, 'admin-uuid');
      expect(result.code).toBe('CS101');
      expect(result.credit).toBe(3);
    });

    it('should throw BadRequestException when credit <= 0', async () => {
      await expect(
        service.createSubject({ ...dto, credit: 0 }, 'admin-uuid'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException on P2002 (duplicate code)', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: {
            create: jest
              .fn()
              .mockRejectedValue({ code: 'P2002', meta: { target: ['code'] } }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      await expect(service.createSubject(dto, 'admin-uuid')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  // ── getSubjectById ──────────────────────────────────────────────────────────

  describe('getSubjectById', () => {
    it('should return SubjectResponseDto when found', async () => {
      mockPrisma.subject.findUnique.mockResolvedValue({
        subjectId: 'sub-1',
        code: 'CS101',
        name: 'Intro',
        credit: 3,
        description: null,
        isActive: true,
        createdAt: null,
        updatedAt: null,
      });
      const result = await service.getSubjectById('sub-1');
      expect(result.subjectId).toBe('sub-1');
    });

    it('should throw NotFoundException when not found', async () => {
      mockPrisma.subject.findUnique.mockResolvedValue(null);
      await expect(service.getSubjectById('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ── deleteSubject ───────────────────────────────────────────────────────────

  describe('deleteSubject', () => {
    it('should throw ConflictException when referenced by class_section', async () => {
      mockPrisma.subject.findUnique.mockResolvedValue({
        subjectId: 'sub-1',
        code: 'CS101',
      });
      mockPrisma.classSection.count.mockResolvedValue(2);

      await expect(
        service.deleteSubject('sub-1', 'admin-uuid'),
      ).rejects.toThrow(ConflictException);
    });

    it('should delete subject when no class sections reference it', async () => {
      mockPrisma.subject.findUnique.mockResolvedValue({
        subjectId: 'sub-1',
        code: 'CS101',
      });
      mockPrisma.classSection.count.mockResolvedValue(0);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({ subject: { delete: jest.fn() }, auditLog: { create: jest.fn() } }),
      );

      const result = await service.deleteSubject('sub-1', 'admin-uuid');
      expect(result.deletedSubjectId).toBe('sub-1');
    });
  });
});
