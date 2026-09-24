import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { DashboardService } from './dashboard.service';

const mockPrisma = {
  semester: {
    findFirst: jest.fn(),
  },
  classSection: {
    count: jest.fn(),
    findMany: jest.fn(),
  },
  user: {
    count: jest.fn(),
  },
  attendance: {
    groupBy: jest.fn(),
  },
  classSession: {
    count: jest.fn(),
    findMany: jest.fn(),
    groupBy: jest.fn(),
  },
  enrollment: {
    groupBy: jest.fn(),
    findMany: jest.fn(),
  },
  sectionSchedule: {
    findMany: jest.fn(),
  },
};

describe('DashboardService', () => {
  let service: DashboardService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);
    jest.clearAllMocks();
  });

  describe('getAdminStats', () => {
    it('should return admin KPI stats successfully', async () => {
      mockPrisma.semester.findFirst.mockResolvedValue({ semesterId: 'sem-1' });
      mockPrisma.classSection.count.mockResolvedValue(10);
      mockPrisma.user.count.mockResolvedValue(150);
      mockPrisma.attendance.groupBy.mockResolvedValue([
        { status: 'present', _count: { attendanceId: 80 } },
        { status: 'late', _count: { attendanceId: 10 } },
        { status: 'absent', _count: { attendanceId: 10 } },
      ]);
      mockPrisma.classSession.count.mockResolvedValue(3);

      const result = await service.getAdminStats();

      expect(result.totalClasses).toBe(10);
      expect(result.totalStudents).toBe(150);
      expect(result.overallAttendanceRate).toBe(90); // (80 + 10) / 100 * 100
      expect(result.activeClassesNow).toBe(3);
    });

    it('should handle zero attendance records without dividing by zero', async () => {
      mockPrisma.semester.findFirst.mockResolvedValue(null);
      mockPrisma.classSection.count.mockResolvedValue(0);
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.attendance.groupBy.mockResolvedValue([]);
      mockPrisma.classSession.count.mockResolvedValue(0);

      const result = await service.getAdminStats();

      expect(result.overallAttendanceRate).toBe(0);
    });
  });

  describe('getLecturerStats', () => {
    it('should return empty stats if lecturer has no sections', async () => {
      mockPrisma.classSection.findMany.mockResolvedValue([]);

      const result = await service.getLecturerStats('lec-1');

      expect(result.assignedClassesCount).toBe(0);
      expect(result.totalStudentsCount).toBe(0);
      expect(result.averageAttendanceRate).toBe(0);
      expect(result.todaySessionsCount).toBe(0);
    });

    it('should return aggregate stats for lecturer sections', async () => {
      mockPrisma.classSection.findMany.mockResolvedValue([
        { sectionId: 'sec-1' },
        { sectionId: 'sec-2' },
      ]);
      mockPrisma.enrollment.groupBy.mockResolvedValue([
        { studentId: 'stu-1' },
        { studentId: 'stu-2' },
        { studentId: 'stu-3' },
      ]);
      mockPrisma.attendance.groupBy.mockResolvedValue([
        { status: 'present', _count: { attendanceId: 40 } },
        { status: 'late', _count: { attendanceId: 5 } },
        { status: 'absent', _count: { attendanceId: 5 } },
      ]);
      mockPrisma.classSession.count.mockResolvedValue(2);

      const result = await service.getLecturerStats('lec-1');

      expect(result.assignedClassesCount).toBe(2);
      expect(result.totalStudentsCount).toBe(3);
      expect(result.averageAttendanceRate).toBe(90);
      expect(result.todaySessionsCount).toBe(2);
    });
  });

  describe('getStudentStats', () => {
    it('should return zero stats if student has no enrollments', async () => {
      mockPrisma.enrollment.findMany.mockResolvedValue([]);

      const result = await service.getStudentStats('stu-1');

      expect(result.enrolledCoursesCount).toBe(0);
      expect(result.overallAttendanceRate).toBe(0);
      expect(result.atRiskCoursesCount).toBe(0);
      expect(result.atRiskCourses).toEqual([]);
    });

    it('should compute student stats and detect at-risk courses (>20% absent rate)', async () => {
      mockPrisma.enrollment.findMany.mockResolvedValue([
        {
          enrollmentId: 'enr-1',
          sectionId: 'sec-1',
          section: { subject: { code: 'CS101', name: 'Intro CS' } },
        },
      ]);
      mockPrisma.attendance.groupBy.mockResolvedValue([
        {
          enrollmentId: 'enr-1',
          status: 'present',
          _count: { attendanceId: 6 },
        },
        {
          enrollmentId: 'enr-1',
          status: 'absent',
          _count: { attendanceId: 4 },
        },
      ]);
      mockPrisma.classSession.groupBy.mockResolvedValue([
        { scheduleId: 'sch-1', _count: { sessionId: 10 } },
      ]);
      mockPrisma.sectionSchedule.findMany.mockResolvedValue([
        { scheduleId: 'sch-1', sectionId: 'sec-1' },
      ]);

      const result = await service.getStudentStats('stu-1');

      expect(result.enrolledCoursesCount).toBe(1);
      expect(result.totalPresent).toBe(6);
      expect(result.totalAbsent).toBe(4);
      expect(result.overallAttendanceRate).toBe(60);
      expect(result.atRiskCoursesCount).toBe(1);
      expect(result.atRiskCourses[0].subjectCode).toBe('CS101');
      expect(result.atRiskCourses[0].absentRate).toBe(40);
    });
  });

  describe('getLecturerTodaySessions', () => {
    it('should return empty list if lecturer has no sessions today', async () => {
      mockPrisma.classSession.findMany.mockResolvedValue([]);

      const result = await service.getLecturerTodaySessions('lec-1');

      expect(result).toEqual([]);
    });

    it('should return mapped today sessions with progress ratio', async () => {
      mockPrisma.classSession.findMany.mockResolvedValue([
        {
          sessionId: 'sess-1',
          sessionDate: new Date('2026-08-21T00:00:00.000Z'),
          sessionStatus: 'scheduled',
          networkValidationEnabled: true,
          gpsValidationEnabled: true,
          faceValidationEnabled: true,
          schedule: {
            sectionId: 'sec-1',
            startTime: new Date('1970-01-01T08:00:00.000Z'),
            endTime: new Date('1970-01-01T10:00:00.000Z'),
            room: { room: 'B4-101', building: 'B4' },
            section: {
              subject: { name: 'Programming', code: 'CS101' },
            },
          },
        },
      ]);
      mockPrisma.enrollment.groupBy.mockResolvedValue([
        { sectionId: 'sec-1', _count: { enrollmentId: 20 } },
      ]);
      mockPrisma.attendance.groupBy.mockResolvedValue([
        {
          sessionId: 'sess-1',
          status: 'present',
          _count: { attendanceId: 15 },
        },
      ]);

      const result = await service.getLecturerTodaySessions('lec-1');

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        sessionId: 'sess-1',
        sectionId: 'sec-1',
        courseCode: 'CS101',
        courseName: 'Programming',
        roomCode: 'B4-101',
        building: 'B4',
        presentCount: 15,
        totalEnrolled: 20,
        attendanceRatio: '15/20',
        progressPercentage: 75,
      });
    });
  });

  describe('getAdminActiveClasses', () => {
    it('should return mapped active classes for admin', async () => {
      const todayStr = new Date(Date.now() + 7 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      mockPrisma.classSession.findMany.mockResolvedValue([
        {
          sessionId: 'sess-1',
          sessionDate: new Date(todayStr),
          sessionStatus: 'ongoing',
          schedule: {
            sectionId: 'sec-1',
            startTime: new Date('1970-01-01T00:00:00.000Z'),
            endTime: new Date('1970-01-01T23:59:00.000Z'),
            room: { room: 'B4-101', building: 'B4' },
            section: {
              lecturer: { fullName: 'Dr. Smith' },
              subject: { name: 'Programming', code: 'CS101' },
            },
          },
        },
      ]);
      mockPrisma.enrollment.groupBy.mockResolvedValue([
        { sectionId: 'sec-1', _count: { enrollmentId: 20 } },
      ]);
      mockPrisma.attendance.groupBy.mockResolvedValue([
        {
          sessionId: 'sess-1',
          status: 'present',
          _count: { attendanceId: 10 },
        },
      ]);

      const result = await service.getAdminActiveClasses();

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        sessionId: 'sess-1',
        sectionId: 'sec-1',
        courseCode: 'CS101',
        courseName: 'Programming',
        lecturerName: 'Dr. Smith',
        status: 'ongoing',
        presentCount: 10,
        totalEnrolled: 20,
        attendanceRatio: '10/20',
        progressPercentage: 50,
      });
    });
  });
});
