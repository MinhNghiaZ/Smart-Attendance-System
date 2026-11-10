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
import { ExcelStudentParserService } from './services/excel-student-parser.service';
import { PasswordService } from '../users/services/password.service';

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
  user: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
  },
  role: { findUnique: jest.fn() },
  studentProfile: { create: jest.fn(), upsert: jest.fn() },
  enrollment: {
    count: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    createMany: jest.fn(),
    delete: jest.fn(),
  },
  classSession: { count: jest.fn(), findMany: jest.fn() },
  attendance: { groupBy: jest.fn(), count: jest.fn(), deleteMany: jest.fn() },
  sectionSchedule: { findMany: jest.fn() },
  auditLog: { create: jest.fn() },
  $transaction: jest.fn(),
};

const mockExcelParser = {
  parseStudentFile: jest.fn(),
  generateSampleTemplate: jest.fn(),
};

const mockPasswordService = {
  hashPassword: jest.fn().mockResolvedValue('hashed-12345678'),
};

// ── Fixtures ───────────────────────────────────────────────────────────────────

const ADMIN_ID = 'admin-uuid';
const LECTURER_ID = 'lecturer-uuid';
const SECTION_ID = 'section-uuid';

const activeSubject = {
  subjectId: 'sub-1',
  code: 'CS101',
  name: 'Intro',
  credit: 3,
  isActive: true,
};
const activeSemester = {
  semesterId: 'sem-1',
  semesterName: 'HK2-2025-2026',
  code: null,
  isActive: true,
};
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
  lecturer: {
    userId: LECTURER_ID,
    fullName: 'Dr. Nguyen',
    email: 'nguyen@edu.vn',
  },
  sectionSchedules: [],
  enrollments: [],
};

// ── Test Suite ─────────────────────────────────────────────────────────────────

describe('ClassSectionsService', () => {
  let service: ClassSectionsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClassSectionsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ExcelStudentParserService, useValue: mockExcelParser },
        { provide: PasswordService, useValue: mockPasswordService },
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

    it('should throw NotFoundException when subject not found or inactive', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: { findUnique: jest.fn().mockResolvedValue(null) },
        }),
      );

      await expect(service.createSection(dto, ADMIN_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException when semester not found or inactive', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: { findUnique: jest.fn().mockResolvedValue(activeSubject) },
          semester: { findUnique: jest.fn().mockResolvedValue(null) },
        }),
      );

      await expect(service.createSection(dto, ADMIN_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when user is not a lecturer', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          subject: { findUnique: jest.fn().mockResolvedValue(activeSubject) },
          semester: { findUnique: jest.fn().mockResolvedValue(activeSemester) },
          user: {
            findUnique: jest.fn().mockResolvedValue({
              ...lecturerUser,
              role: { roleName: 'student' },
            }),
          },
        }),
      );

      await expect(service.createSection(dto, ADMIN_ID)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ── getSectionById ─────────────────────────────────────────────────────────

  describe('getSectionById', () => {
    it('should return section for admin', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.count.mockResolvedValue(25);
      mockPrisma.classSession.count.mockResolvedValue(10);
      mockPrisma.sectionSchedule.findMany.mockResolvedValue([]);

      const result = await service.getSectionById(
        SECTION_ID,
        ADMIN_ID,
        'admin',
      );
      expect(result.sectionId).toBe(SECTION_ID);
      expect(result.enrollmentCount).toBe(0);
    });

    it('should return section for assigned lecturer', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.count.mockResolvedValue(0);
      mockPrisma.classSession.count.mockResolvedValue(0);
      mockPrisma.sectionSchedule.findMany.mockResolvedValue([]);

      const result = await service.getSectionById(
        SECTION_ID,
        LECTURER_ID,
        'lecturer',
      );
      expect(result.sectionId).toBe(SECTION_ID);
    });

    it('should throw ForbiddenException for unassigned lecturer', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      await expect(
        service.getSectionById(SECTION_ID, 'other-lec', 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException for unenrolled student', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.findFirst.mockResolvedValue(null);
      await expect(
        service.getSectionById(SECTION_ID, 'stu-1', 'student'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when section does not exist', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(null);
      await expect(
        service.getSectionById('missing-id', ADMIN_ID, 'admin'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ── listSections — role-based scoping ──────────────────────────────────────

  describe('listSections', () => {
    const baseQuery = {
      page: 1,
      limit: 10,
      sortBy: 'createdAt' as const,
      sortOrder: 'desc' as const,
    };

    it('Lecturer role: forces where.lecturerId = req.user.sub (ignores query param)', async () => {
      let capturedWhere: any;
      mockPrisma.$transaction.mockImplementation(async (arr: any) => {
        return [[], 0];
      });
      mockPrisma.classSection.findMany.mockImplementation(({ where }: any) => {
        capturedWhere = where;
        return Promise.resolve([]);
      });
      mockPrisma.classSection.count.mockResolvedValue(0);

      mockPrisma.$transaction.mockImplementation((arr: any) =>
        Promise.all([
          mockPrisma.classSection.findMany({
            where: { lecturerId: LECTURER_ID },
          }),
          Promise.resolve(0),
        ]),
      );

      await service.listSections(
        { ...baseQuery, lecturerId: 'some-other-uuid' },
        LECTURER_ID,
        'lecturer',
      );

      const call = mockPrisma.classSection.findMany.mock.calls[0]?.[0];
      expect(call?.where?.lecturerId).toBe(LECTURER_ID);
    });

    it('Student role: forces enrollment filter, ignores lecturerId query param', async () => {
      mockPrisma.$transaction.mockImplementation((arr: any) =>
        Promise.all([
          mockPrisma.classSection.findMany({
            where: { enrollments: { some: { studentId: 'stu-1' } } },
          }),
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
      mockPrisma.enrollment.count.mockResolvedValue(5);
      mockPrisma.attendance.count.mockResolvedValue(0);
      await expect(service.deleteSection(SECTION_ID, ADMIN_ID)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should throw ConflictException when attendance records exist', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.count.mockResolvedValue(0);
      mockPrisma.attendance.count.mockResolvedValue(2);
      await expect(service.deleteSection(SECTION_ID, ADMIN_ID)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should delete when no enrollments or attendance records exist', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(sectionRow);
      mockPrisma.enrollment.count.mockResolvedValue(0);
      mockPrisma.attendance.count.mockResolvedValue(0);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: { delete: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      const result = await service.deleteSection(SECTION_ID, ADMIN_ID);
      expect(result.deletedSectionId).toBe(SECTION_ID);
    });

    it('should throw NotFoundException when section not found', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(null);
      await expect(service.deleteSection('missing', ADMIN_ID)).rejects.toThrow(
        NotFoundException,
      );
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
        service.updateSection(
          SECTION_ID,
          { subjectId: 'sub-2' },
          LECTURER_ID,
          'lecturer',
        ),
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
        service.updateSection(
          SECTION_ID,
          { lecturerId: 'new-lec' },
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should update section attendance time windows successfully', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue({
              ...sectionRow,
              sectionSchedules: [],
            }),
            update: jest.fn().mockResolvedValue({
              ...sectionRow,
              earlyBufferMinutes: 15,
              gracePeriodMinutes: 20,
              maxLateMinutes: 45,
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.updateSection(
        SECTION_ID,
        { earlyBufferMinutes: 15, gracePeriodMinutes: 20, maxLateMinutes: 45 },
        LECTURER_ID,
        'lecturer',
      );

      expect(result.earlyBufferMinutes).toBe(15);
      expect(result.gracePeriodMinutes).toBe(20);
      expect(result.maxLateMinutes).toBe(45);
    });

    it('should throw BadRequestException when gracePeriodMinutes > maxLateMinutes', async () => {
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
        service.updateSection(
          SECTION_ID,
          { gracePeriodMinutes: 40, maxLateMinutes: 20 },
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ── getSectionSessions ─────────────────────────────────────────────────────

  describe('getSectionSessions', () => {
    it('should return paginated sessions with attendance summaries', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue({
        sectionId: SECTION_ID,
        lecturerId: LECTURER_ID,
      });
      const sampleSession = {
        sessionId: 'sess-1',
        sessionDate: new Date('2025-03-01T00:00:00.000Z'),
        sessionStatus: 'completed',
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
        schedule: {
          dayOfWeek: 'Monday',
          startTime: new Date('1970-01-01T08:00:00.000Z'),
          endTime: new Date('1970-01-01T10:00:00.000Z'),
          room: { room: 'B4-101' },
        },
      };
      mockPrisma.$transaction.mockResolvedValue([[sampleSession], 1]);
      mockPrisma.attendance.groupBy.mockResolvedValue([
        {
          sessionId: 'sess-1',
          status: 'present',
          _count: { attendanceId: 18 },
        },
        { sessionId: 'sess-1', status: 'late', _count: { attendanceId: 2 } },
      ]);
      mockPrisma.enrollment.count.mockResolvedValue(20);

      const result = await service.getSectionSessions(
        SECTION_ID,
        {},
        ADMIN_ID,
        'admin',
      );

      expect(result.data.length).toBe(1);
      expect(result.data[0].sessionId).toBe('sess-1');
      expect(result.data[0].summary.presentCount).toBe(18);
      expect(result.data[0].summary.lateCount).toBe(2);
      expect(result.data[0].summary.attendanceRate).toBe(100);
      expect(result.meta.total).toBe(1);
    });

    it('should throw ForbiddenException if lecturer does not own the section', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue({
        sectionId: SECTION_ID,
        lecturerId: 'other-lec',
      });
      await expect(
        service.getSectionSessions(SECTION_ID, {}, LECTURER_ID, 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ── getSectionStudents ─────────────────────────────────────────────────────

  describe('getSectionStudents', () => {
    it('should return enrolled students with attendance rates', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue({
        lecturerId: LECTURER_ID,
      });
      const sampleEnrollment = {
        enrollmentId: 'enr-1',
        createdAt: new Date('2025-01-01'),
        student: {
          userId: 'stu-1',
          username: '210001',
          fullName: 'Nguyen Van A',
          email: 'a@eiu.edu.vn',
          avatarUrl: null,
          studentProfile: { registeredAt: new Date() },
        },
      };
      mockPrisma.$transaction.mockResolvedValue([[sampleEnrollment], 1]);
      mockPrisma.classSession.count.mockResolvedValue(10);
      mockPrisma.attendance.groupBy.mockResolvedValue([
        {
          enrollmentId: 'enr-1',
          status: 'present',
          _count: { attendanceId: 8 },
        },
        { enrollmentId: 'enr-1', status: 'late', _count: { attendanceId: 1 } },
      ]);

      const result = await service.getSectionStudents(
        SECTION_ID,
        {},
        LECTURER_ID,
        'lecturer',
      );

      expect(result.data.length).toBe(1);
      expect(result.data[0].studentId).toBe('stu-1');
      expect(result.data[0].faceRegistered).toBe(true);
      expect(result.data[0].attendanceStats.attendanceRate).toBe(90);
    });
  });

  // ── enrollStudents & unenrollStudent ───────────────────────────────────────

  describe('enrollStudents', () => {
    it('should enroll new students and skip already enrolled ones', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest
              .fn()
              .mockResolvedValue({ lecturerId: LECTURER_ID }),
          },
          user: {
            findMany: jest.fn().mockResolvedValue([
              {
                userId: 'stu-1',
                isActive: true,
                role: { roleName: 'student' },
              },
              {
                userId: 'stu-2',
                isActive: true,
                role: { roleName: 'student' },
              },
            ]),
          },
          enrollment: {
            findMany: jest.fn().mockResolvedValue([{ studentId: 'stu-1' }]),
            createMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.enrollStudents(
        SECTION_ID,
        { studentIds: ['stu-1', 'stu-2'] },
        ADMIN_ID,
        'admin',
      );

      expect(result.enrolled).toBe(1);
      expect(result.skipped).toContain('stu-1');
    });

    it('should throw BadRequestException if a user is not an active student', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest
              .fn()
              .mockResolvedValue({ lecturerId: LECTURER_ID }),
          },
          user: {
            findMany: jest.fn().mockResolvedValue([
              {
                userId: 'stu-1',
                username: 'stu_1',
                isActive: false,
                role: { roleName: 'student' },
              },
            ]),
          },
        }),
      );

      await expect(
        service.enrollStudents(
          SECTION_ID,
          { studentIds: ['stu-1'] },
          ADMIN_ID,
          'admin',
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('unenrollStudent', () => {
    it('should throw ConflictException if student has finalized attendance history', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest
              .fn()
              .mockResolvedValue({ lecturerId: LECTURER_ID }),
          },
          enrollment: {
            findFirst: jest.fn().mockResolvedValue({ enrollmentId: 'enr-1' }),
          },
          attendance: {
            count: jest.fn().mockResolvedValue(3),
          },
        }),
      );

      await expect(
        service.unenrollStudent(SECTION_ID, 'stu-1', ADMIN_ID, 'admin'),
      ).rejects.toThrow(ConflictException);
    });

    it('should successfully unenroll student when no finalized attendance exists', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest
              .fn()
              .mockResolvedValue({ lecturerId: LECTURER_ID }),
          },
          enrollment: {
            findFirst: jest.fn().mockResolvedValue({ enrollmentId: 'enr-1' }),
            delete: jest.fn(),
          },
          attendance: {
            count: jest.fn().mockResolvedValue(0),
            deleteMany: jest.fn(),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.unenrollStudent(
        SECTION_ID,
        'stu-1',
        ADMIN_ID,
        'admin',
      );
      expect(result.deletedEnrollmentId).toBe('enr-1');
    });
  });

  // ── importStudentsFromExcel ────────────────────────────────────────────────

  describe('importStudentsFromExcel', () => {
    const dummyBuffer = Buffer.from('dummy-excel-data');

    beforeEach(() => {
      mockPrisma.classSection.findUnique.mockResolvedValue({
        sectionId: SECTION_ID,
        lecturerId: LECTURER_ID,
      });
      mockPrisma.role.findUnique.mockResolvedValue({
        roleId: 'role-student-uuid',
        roleName: 'student',
      });
      mockExcelParser.generateSampleTemplate.mockResolvedValue(
        Buffer.from('sample-template-buffer'),
      );
    });

    it('should throw NotFoundException if section does not exist', async () => {
      mockPrisma.classSection.findUnique.mockResolvedValue(null);
      await expect(
        service.importStudentsFromExcel(
          'non-existent-id',
          dummyBuffer,
          'file.xlsx',
          true,
          LECTURER_ID,
          'lecturer',
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if lecturer does not own the section', async () => {
      await expect(
        service.importStudentsFromExcel(
          SECTION_ID,
          dummyBuffer,
          'file.xlsx',
          true,
          'other-lecturer-id',
          'lecturer',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return simulation preview without DB writes when dryRun is true', async () => {
      mockExcelParser.parseStudentFile.mockResolvedValue({
        totalRows: 1,
        validStudents: [
          {
            rowNumber: 12,
            mssv: '2200000001',
            fullName: 'Nguyễn Minh Anh',
            email: 'student01.demo@eiu.edu.vn',
            isValid: true,
          },
        ],
        invalidRows: [],
      });
      mockPrisma.user.findMany.mockResolvedValue([]);
      mockPrisma.enrollment.findMany.mockResolvedValue([]);

      const result = await service.importStudentsFromExcel(
        SECTION_ID,
        dummyBuffer,
        'test.xlsx',
        true, // dryRun
        LECTURER_ID,
        'lecturer',
      );

      expect(result.isDryRun).toBe(true);
      expect(result.summary.total).toBe(1);
      expect(result.summary.created).toBe(1);
      expect(result.summary.enrolled).toBe(0);
      expect(result.summary.skipped).toBe(0);
      expect(result.summary.failed).toBe(0);
      expect(result.summary.defaultPassword).toBe('12345678');
      expect(result.details[0].status).toBe('created');
      // In dryRun mode, no password hashing or DB transactions
      expect(mockPasswordService.hashPassword).not.toHaveBeenCalled();
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('should handle all matching matrix cases and preserve the total invariant', async () => {
      mockExcelParser.parseStudentFile.mockResolvedValue({
        totalRows: 6,
        validStudents: [
          // 1. New user -> created
          {
            rowNumber: 12,
            mssv: '2231200001',
            fullName: 'New Student',
            email: 'new.student@eiu.edu.vn',
            isValid: true,
          },
          // 2. Existing user already in section -> skipped
          {
            rowNumber: 13,
            mssv: '2231200002',
            fullName: 'Enrolled Student',
            email: 'enrolled@eiu.edu.vn',
            isValid: true,
          },
          // 3. Existing user not in section -> enrolled
          {
            rowNumber: 14,
            mssv: '2231200003',
            fullName: 'Unenrolled Student',
            email: 'unenrolled@eiu.edu.vn',
            isValid: true,
          },
          // 4. Cross-conflict: MSSV matches userA, but email matches userB -> failed
          {
            rowNumber: 15,
            mssv: '2200000004',
            fullName: 'Conflict Student',
            email: 'other.email@eiu.edu.vn',
            isValid: true,
          },
          // 5. Email-only mismatch: MSSV not found, but email matches userB -> failed
          {
            rowNumber: 16,
            mssv: '2231200005',
            fullName: 'Mismatch Student',
            email: 'existing.someone@eiu.edu.vn',
            isValid: true,
          },
        ],
        invalidRows: [
          // 6. Pre-validation syntax error -> failed
          {
            rowNumber: 17,
            mssv: 'bad_mssv',
            fullName: 'Bad Format',
            email: 'bad@gmail.com',
            isValid: false,
            validationError:
              'Email sinh viên phải có đuôi trường học @eiu.edu.vn.',
          },
        ],
      });

      const userA = {
        userId: 'user-a-uuid',
        username: '2231200002',
        email: 'enrolled@eiu.edu.vn',
        isActive: true,
        role: { roleName: 'student' },
      };
      const userB = {
        userId: 'user-b-uuid',
        username: '2231200003',
        email: 'unenrolled@eiu.edu.vn',
        isActive: true,
        role: { roleName: 'student' },
      };
      const userC = {
        userId: 'user-c-uuid',
        username: '2200000004',
        email: 'c.student@eiu.edu.vn',
        isActive: true,
        role: { roleName: 'student' },
      };
      const userD = {
        userId: 'user-d-uuid',
        username: 'other_username',
        email: 'other.email@eiu.edu.vn',
        isActive: true,
        role: { roleName: 'student' },
      };
      const userE = {
        userId: 'user-e-uuid',
        username: 'someone_username',
        email: 'existing.someone@eiu.edu.vn',
        isActive: true,
        role: { roleName: 'student' },
      };

      mockPrisma.user.findMany.mockResolvedValue([
        userA,
        userB,
        userC,
        userD,
        userE,
      ]);
      // userA is already enrolled in section
      mockPrisma.enrollment.findMany.mockResolvedValue([
        { studentId: userA.userId },
      ]);

      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          user: {
            create: jest.fn().mockResolvedValue({ userId: 'new-user-uuid' }),
          },
          studentProfile: { create: jest.fn(), upsert: jest.fn() },
          enrollment: { create: jest.fn() },
        }),
      );

      const result = await service.importStudentsFromExcel(
        SECTION_ID,
        dummyBuffer,
        'full_test.xlsx',
        false, // Real execution
        ADMIN_ID,
        'admin',
      );

      expect(result.isDryRun).toBe(false);
      expect(result.summary.total).toBe(6);
      expect(result.summary.created).toBe(1);
      expect(result.summary.enrolled).toBe(1);
      expect(result.summary.skipped).toBe(1);
      expect(result.summary.failed).toBe(3);

      // Invariant assertion: total == created + enrolled + skipped + failed
      expect(result.summary.total).toBe(
        result.summary.created +
          result.summary.enrolled +
          result.summary.skipped +
          result.summary.failed,
      );

      // Verify default password was hashed exactly once for the batch
      expect(mockPasswordService.hashPassword).toHaveBeenCalledTimes(1);
      expect(mockPasswordService.hashPassword).toHaveBeenCalledWith('12345678');
    });

    it('should return sample template stream buffer via getImportTemplate', async () => {
      const buffer = await service.getImportTemplate();
      expect(buffer).toBeDefined();
      expect(mockExcelParser.generateSampleTemplate).toHaveBeenCalled();
    });
  });
});
