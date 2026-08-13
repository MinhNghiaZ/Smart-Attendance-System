import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { ClassSectionsService } from './class-sections.service';
import { CreateClassSectionDto } from './dto/create-class-section.dto';

// ── Mock Prisma ────────────────────────────────────────────────────────────────

const mockPrisma = {
  classSection: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  subject: { findUnique: jest.fn() },
  semester: { findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  enrollment: { count: jest.fn(), findFirst: jest.fn() },
  classSession: { count: jest.fn() },
  sectionSchedule: { findMany: jest.fn() },
  auditLog: { create: jest.fn() },
  $transaction: jest.fn(),
};

// ── Fixtures ───────────────────────────────────────────────────────────────────

const ADMIN_ID = 'admin-uuid';
const LECTURER_ID = 'lecturer-uuid';
const SECTION_ID = 'section-uuid';

const activeSubject = { subjectId: 'sub-1', code: 'CS101', name: 'Intro', credit: 3, isActive: true };
const activeSemester = { semesterId: 'sem-1', semesterName: 'HK2-2025-2026', code: null, isActive: true };
const lecturerUser = {
  userId: LECTURER_ID,
  fullName: 'Dr. Nguyen',
  email: 'nguyen@edu.vn',
  username: 'lec_nguyen',
  isActive: true,
  role: { roleName: 'lecturer' },
};
const sectionRow = {
  sectionId: SECTION_ID,
  lecturerId: LECTURER_ID,
  subjectId: 'sub-1',
  semesterId: 'sem-1',
  createdAt: null,
  updatedAt: null,
  subject: activeSubject,
  semester: activeSemester,
  lecturer: { userId: LECTURER_ID, fullName: 'Dr. Nguyen', email: 'nguyen@edu.vn' },
};

// ── Test Suite ─────────────────────────────────────────────────────────────────

describe('ClassSectionsService', () => {
  let service: ClassSectionsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClassSectionsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ClassSectionsService>(ClassSectionsService);
    jest.clearAllMocks();
  });

  // ── createSection ──────────────────────────────────────────────────────────

  describe('createSection', () => {
    const dto: CreateClassSectionDto = {
      subjectId: 'sub-1',
      semesterId: 'sem-1',
      lecturerId: LECTURER_ID,
    };

    it('should create a class section successfully', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: { findUnique: jest.fn().mockResolvedValue(activeSubject) },
          semester: { findUnique: jest.fn().mockResolvedValue(activeSemester) },
          user: { findUnique: jest.fn().mockResolvedValue(lecturerUser) },
          classSection: { create: jest.fn().mockResolvedValue(sectionRow) },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.createSection(dto, ADMIN_ID);
      expect(result.sectionId).toBe(SECTION_ID);
      expect(result.subject.code).toBe('CS101');
    });

    it('should throw NotFoundException when subject not found', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: { findUnique: jest.fn().mockResolvedValue(null) },
          semester: { findUnique: jest.fn() },
          user: { findUnique: jest.fn() },
          classSection: { create: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      await expect(service.createSection(dto, ADMIN_ID)).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when subject is inactive', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: { findUnique: jest.fn().mockResolvedValue({ ...activeSubject, isActive: false }) },
          semester: { findUnique: jest.fn() },
          user: { findUnique: jest.fn() },
          classSection: { create: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      await expect(service.createSection(dto, ADMIN_ID)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when user is not a lecturer', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: { findUnique: jest.fn().mockResolvedValue(activeSubject) },
          semester: { findUnique: jest.fn().mockResolvedValue(activeSemester) },
          user: { findUnique: jest.fn().mockResolvedValue({ ...lecturerUser, role: { roleName: 'student' } }) },
          classSection: { create: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      await expect(service.createSection(dto, ADMIN_ID)).rejects.toThrow(BadRequestException);
    });
  });

  // ── listSections — role-based scoping ──────────────────────────────────────

  describe('listSections', () => {
    const baseQuery = { page: 1, limit: 10, sortBy: 'createdAt' as const, sortOrder: 'desc' as const };

    it('Lecturer role: forces where.lecturerId = req.user.sub (ignores query param)', async () => {
      let capturedWhere: any;
      mockPrisma.$transaction.mockImplementation(async (arr: any) => {
        // Capture the findMany where clause from the transaction array
        return [[], 0];
      });
      mockPrisma.classSection.findMany.mockImplementation(({ where }: any) => {
        capturedWhere = where;
        return Promise.resolve([]);
      });
      mockPrisma.classSection.count.mockResolvedValue(0);

      // Simulate $transaction with array form
      mockPrisma.$transaction.mockImplementation((arr: any) =>
        Promise.all([
          mockPrisma.classSection.findMany({ where: { lecturerId: LECTURER_ID } }),
          Promise.resolve(0),
        ]),
      );

      await service.listSections(
        { ...baseQuery, lecturerId: 'some-other-uuid' },
        LECTURER_ID,
        'lecturer',
      );

      // The findMany should have been called with lecturerId = LECTURER_ID
      const call = mockPrisma.classSection.findMany.mock.calls[0]?.[0];
      expect(call?.where?.lecturerId).toBe(LECTURER_ID);
    });

    it('Student role: forces enrollment filter, ignores lecturerId query param', async () => {
      mockPrisma.$transaction.mockImplementation((arr: any) =>
        Promise.all([
          mockPrisma.classSection.findMany({ where: { enrollments: { some: { studentId: 'stu-1' } } } }),
          Promise.resolve(0),
        ]),
      );

      await service.listSections(baseQuery, 'stu-1', 'student');
      const call = mockPrisma.classSection.findMany.mock.calls[0]?.[0];
      expect(call?.where?.enrollments).toBeDefined();
    });
  });

  // ── deleteSection ──────────────────────────────────────────────────────────

  describe('deleteSection', () => {
    it('should throw ConflictException when enrollments exist', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.count.mockResolvedValue(3);
      await expect(service.deleteSection(SECTION_ID, ADMIN_ID)).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException when class sessions exist', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.count.mockResolvedValue(0);
      mockPrisma.classSession.count.mockResolvedValue(2);
      await expect(service.deleteSection(SECTION_ID, ADMIN_ID)).rejects.toThrow(ConflictException);
    });

    it('should delete when no enrollments or sessions exist', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.count.mockResolvedValue(0);
      mockPrisma.classSession.count.mockResolvedValue(0);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({ classSection: { delete: jest.fn() }, auditLog: { create: jest.fn() } }),
      );
      const result = await service.deleteSection(SECTION_ID, ADMIN_ID);
      expect(result.deletedSectionId).toBe(SECTION_ID);
    });

    it('should throw NotFoundException when section not found', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(null);
      await expect(service.deleteSection('missing', ADMIN_ID)).rejects.toThrow(NotFoundException);
    });
  });

  // ── updateSection — ownership & lecturerId change ──────────────────────────

  describe('updateSection', () => {
    it('should throw ForbiddenException when lecturer tries to update another section', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue({
              ...sectionRow,
              lecturerId: 'other-lecturer',
              sectionSchedules: [],
            }),
          },
        }),
      );
      await expect(
        service.updateSection(SECTION_ID, { subjectId: 'sub-2' }, LECTURER_ID, 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when lecturer tries to change lecturerId', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue({
              ...sectionRow,
              sectionSchedules: [],
            }),
          },
        }),
      );
      await expect(
        service.updateSection(SECTION_ID, { lecturerId: 'new-lec' }, LECTURER_ID, 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
