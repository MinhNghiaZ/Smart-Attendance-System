import { DashboardController } from './dashboard.controller';
import { LecturerController } from './lecturer.controller';
import { LecturerTimetableController } from './lecturer-timetable.controller';

describe('Dashboard & Lecturer Controllers', () => {
  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';
  const SCHEDULE_ID = '01950000-0000-7000-8000-000000000201';
  const SESSION_ID = '01950000-0000-7000-8000-000000000301';

  describe('DashboardController & LecturerController', () => {
    let dashboardController: DashboardController;
    let lecturerController: LecturerController;
    let mockDashboardService: any;

    beforeEach(() => {
      mockDashboardService = {
        getAdminStats: jest.fn().mockResolvedValue({ totalStudents: 100 }),
        getAdminActiveClasses: jest.fn().mockResolvedValue([]),
        getLecturerStats: jest.fn().mockResolvedValue({ assignedClasses: 3 }),
        getLecturerTodaySessions: jest.fn().mockResolvedValue([]),
        getStudentStats: jest.fn().mockResolvedValue({ attendanceRate: 95 }),
      };

      dashboardController = new DashboardController(mockDashboardService);
      lecturerController = new LecturerController(mockDashboardService);
    });

    it('should route admin, lecturer, and student dashboard endpoints accurately', async () => {
      expect(await dashboardController.getAdminStats()).toEqual({
        totalStudents: 100,
      });
      expect(await dashboardController.getAdminActiveClasses()).toEqual([]);

      const lecReq = { user: { sub: LECTURER_ID } } as any;
      expect(await dashboardController.getLecturerStats(lecReq)).toEqual({
        assignedClasses: 3,
      });
      expect(
        await dashboardController.getLecturerTodaySessions(lecReq),
      ).toEqual([]);
      expect(await lecturerController.getLecturerTodaySessions(lecReq)).toEqual(
        [],
      );

      const stuReq = { user: { sub: STUDENT_ID } } as any;
      expect(await dashboardController.getStudentStats(stuReq)).toEqual({
        attendanceRate: 95,
      });
    });
  });

  describe('LecturerTimetableController', () => {
    let timetableController: LecturerTimetableController;
    let mockTimetableService: any;

    beforeEach(() => {
      mockTimetableService = {
        getLecturerSchedules: jest.fn().mockResolvedValue([]),
        getLecturerWeeklySessions: jest.fn().mockResolvedValue([]),
        getScheduleDetail: jest
          .fn()
          .mockResolvedValue({ scheduleId: SCHEDULE_ID }),
        rescheduleSession: jest
          .fn()
          .mockResolvedValue({ sessionId: SESSION_ID }),
        cancelSession: jest
          .fn()
          .mockResolvedValue({ message: 'Cancelled', sessionId: SESSION_ID }),
        createMakeUpSession: jest
          .fn()
          .mockResolvedValue({ sessionId: SESSION_ID }),
      };
      timetableController = new LecturerTimetableController(
        mockTimetableService,
      );
    });

    it('should forward JWT lecturerId and DTOs to LecturerTimetableService', async () => {
      const req = { user: { sub: LECTURER_ID } } as any;

      await timetableController.getSchedules({ semesterId: 's1' }, req);
      expect(mockTimetableService.getLecturerSchedules).toHaveBeenCalledWith(
        LECTURER_ID,
        { semesterId: 's1' },
      );

      await timetableController.getWeeklySessions(
        { weekStart: '2027-03-15' },
        req,
      );
      expect(
        mockTimetableService.getLecturerWeeklySessions,
      ).toHaveBeenCalledWith(LECTURER_ID, { weekStart: '2027-03-15' });

      await timetableController.getScheduleDetail(SCHEDULE_ID, req);
      expect(mockTimetableService.getScheduleDetail).toHaveBeenCalledWith(
        SCHEDULE_ID,
        LECTURER_ID,
      );

      await timetableController.rescheduleSession(
        SESSION_ID,
        { newDate: '2027-03-20' },
        req,
      );
      expect(mockTimetableService.rescheduleSession).toHaveBeenCalledWith(
        SESSION_ID,
        { newDate: '2027-03-20' },
        LECTURER_ID,
      );

      await timetableController.cancelSession(
        SESSION_ID,
        { reason: 'Off' },
        req,
      );
      expect(mockTimetableService.cancelSession).toHaveBeenCalledWith(
        SESSION_ID,
        { reason: 'Off' },
        LECTURER_ID,
      );

      const makeupDto = {
        sectionId: 'sec-1',
        makeUpDate: '2027-04-01',
        roomId: 'room-1',
        startTime: '08:00',
        endTime: '10:00',
      };
      await timetableController.createMakeUpSession(makeupDto, req);
      expect(mockTimetableService.createMakeUpSession).toHaveBeenCalledWith(
        makeupDto,
        LECTURER_ID,
      );
    });
  });
});
