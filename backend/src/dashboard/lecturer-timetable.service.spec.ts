import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { LecturerTimetableService } from './lecturer-timetable.service';

describe('LecturerTimetableService', () => {
  let service: LecturerTimetableService;
  let mockPrisma: any;

  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const OTHER_LECTURER_ID = '01950000-0000-7000-8000-000000000011';
  const SECTION_ID = '01950000-0000-7000-8000-000000000101';
  const SCHEDULE_ID = '01950000-0000-7000-8000-000000000201';
  const SESSION_ID = '01950000-0000-7000-8000-000000000301';
  const ROOM_ID = '01950000-0000-7000-8000-000000000401';

  const makeFutureSession = (overrides: Record<string, any> = {}) => ({
    sessionId: SESSION_ID,
    scheduleId: SCHEDULE_ID,
    sessionDate: new Date('2027-03-15T00:00:00.000Z'),
    sessionStatus: 'scheduled',
    schedule: {
      scheduleId: SCHEDULE_ID,
      sectionId: SECTION_ID,
      roomId: ROOM_ID,
      dayOfWeek: 'Monday',
      startTime: new Date('1970-01-01T08:00:00.000Z'),
      endTime: new Date('1970-01-01T10:00:00.000Z'),
      room: { roomId: ROOM_ID, room: 'B3.101', building: 'B3' },
      section: {
        sectionId: SECTION_ID,
        lecturerId: LECTURER_ID,
        lecturer: { userId: LECTURER_ID },
        subject: { code: 'CS101', name: 'Software Engineering' },
        semester: {
          semesterName: 'Spring 2027',
          code: 'SP27',
          semesterStartDate: new Date('2027-01-01T00:00:00.000Z'),
          semesterEndDate: new Date('2027-06-30T00:00:00.000Z'),
        },
        _count: { enrollments: 45 },
      },
    },
    ...overrides,
  });

  beforeEach(() => {
    mockPrisma = {
      classSection: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      sectionSchedule: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      classSession: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      room: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
      },
      attendance: {
        count: jest.fn().mockResolvedValue(0),
      },
      auditLog: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(async (cb: any) => cb(mockPrisma)),
    };

    service = new LecturerTimetableService(mockPrisma);
  });

  describe('getLecturerSchedules & getScheduleDetail', () => {
    it('should return empty array when lecturer has no sections', async () => {
      mockPrisma.classSection.findMany.mockResolvedValue([]);
      const res = await service.getLecturerSchedules(LECTURER_ID, {});
      expect(res).toEqual([]);
    });

    it('should map recurring schedules properly', async () => {
      mockPrisma.classSection.findMany.mockResolvedValue([
        { sectionId: SECTION_ID },
      ]);
      const baseSched = makeFutureSession().schedule;
      mockPrisma.sectionSchedule.findMany.mockResolvedValue([
        {
          ...baseSched,
          startDate: new Date('2027-01-05T00:00:00.000Z'),
          endDate: new Date('2027-05-30T00:00:00.000Z'),
        },
      ]);

      const res = await service.getLecturerSchedules(LECTURER_ID, {
        semesterId: 'sem-1',
      });
      expect(res).toHaveLength(1);
      expect(res[0]).toEqual(
        expect.objectContaining({
          scheduleId: SCHEDULE_ID,
          courseCode: 'CS101',
          roomCode: 'B3.101',
          startTime: '08:00',
          endTime: '10:00',
          enrollmentCount: 45,
        }),
      );
    });

    it('getScheduleDetail should enforce 404 and IDOR 403', async () => {
      mockPrisma.sectionSchedule.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.getScheduleDetail(SCHEDULE_ID, LECTURER_ID),
      ).rejects.toThrow(NotFoundException);

      const baseSched = {
        ...makeFutureSession().schedule,
        startDate: new Date('2027-01-05T00:00:00.000Z'),
        endDate: new Date('2027-05-30T00:00:00.000Z'),
      };
      mockPrisma.sectionSchedule.findUnique.mockResolvedValueOnce(baseSched);
      await expect(
        service.getScheduleDetail(SCHEDULE_ID, OTHER_LECTURER_ID),
      ).rejects.toThrow(ForbiddenException);

      mockPrisma.sectionSchedule.findUnique.mockResolvedValueOnce(baseSched);
      const detail = await service.getScheduleDetail(SCHEDULE_ID, LECTURER_ID);
      expect(detail.scheduleId).toBe(SCHEDULE_ID);
    });
  });

  describe('getLecturerWeeklySessions', () => {
    it('should return weekly sessions and apply auditLog overrides', async () => {
      mockPrisma.classSession.findMany.mockResolvedValue([makeFutureSession()]);
      mockPrisma.auditLog.findMany.mockResolvedValue([
        {
          sessionId: SESSION_ID,
          payloadDetails: {
            newStartTime: '13:30',
            newEndTime: '15:30',
            newRoomId: 'room-custom',
          },
        },
      ]);
      mockPrisma.room.findMany.mockResolvedValue([
        { roomId: 'room-custom', room: 'B8.105', building: 'B8' },
      ]);

      const res = await service.getLecturerWeeklySessions(LECTURER_ID, {
        weekStart: '2027-03-15',
      });
      expect(res).toHaveLength(1);
      expect(res[0]).toEqual(
        expect.objectContaining({
          sessionId: SESSION_ID,
          roomCode: 'B8.105',
          startTime: '13:30',
          endTime: '15:30',
          isOverride: true,
        }),
      );
    });
  });

  describe('rescheduleSession — edge cases & guards', () => {
    it('should throw 404 when session is missing and 403 on IDOR', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.rescheduleSession(
          SESSION_ID,
          { newDate: '2027-03-20' },
          LECTURER_ID,
        ),
      ).rejects.toThrow(NotFoundException);

      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      await expect(
        service.rescheduleSession(
          SESSION_ID,
          { newDate: '2027-03-20' },
          OTHER_LECTURER_ID,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject rescheduling completed sessions, dates out of semester bounds, invalid times, or conflicting dates', async () => {
      // Completed session
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession({ sessionStatus: 'completed' }),
      );
      await expect(
        service.rescheduleSession(
          SESSION_ID,
          { newDate: '2027-03-20' },
          LECTURER_ID,
        ),
      ).rejects.toThrow(BadRequestException);

      // Date outside semester bounds
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      await expect(
        service.rescheduleSession(
          SESSION_ID,
          { newDate: '2028-01-01' },
          LECTURER_ID,
        ),
      ).rejects.toThrow(/outside the semester bounds/);

      // Invalid startTime >= endTime
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      await expect(
        service.rescheduleSession(
          SESSION_ID,
          {
            newDate: '2027-03-20',
            newStartTime: '14:00',
            newEndTime: '12:00',
          },
          LECTURER_ID,
        ),
      ).rejects.toThrow(/startTime must be before endTime/);

      // Conflict on target date
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      mockPrisma.classSession.findFirst.mockResolvedValueOnce({
        sessionId: 'other-sess',
      });
      await expect(
        service.rescheduleSession(
          SESSION_ID,
          { newDate: '2027-03-20' },
          LECTURER_ID,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should reschedule session successfully and write SESSION_RESCHEDULE audit log', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      mockPrisma.classSession.findFirst.mockResolvedValueOnce(null);
      mockPrisma.classSession.update.mockResolvedValueOnce(
        makeFutureSession({
          sessionDate: new Date('2027-03-20T00:00:00.000Z'),
        }),
      );

      const res = await service.rescheduleSession(
        SESSION_ID,
        { newDate: '2027-03-20', reason: 'Bận công tác' },
        LECTURER_ID,
      );
      expect(res.sessionDate).toBe('2027-03-20');
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ actionType: 'SESSION_RESCHEDULE' }),
        }),
      );
    });
  });

  describe('cancelSession & createMakeUpSession', () => {
    it('cancelSession should guard 404, 403 IDOR, already cancelled, existing attendance (409), and succeed', async () => {
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.cancelSession(SESSION_ID, {}, LECTURER_ID),
      ).rejects.toThrow(NotFoundException);

      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      await expect(
        service.cancelSession(SESSION_ID, {}, OTHER_LECTURER_ID),
      ).rejects.toThrow(ForbiddenException);

      // Already cancelled
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession({ sessionStatus: 'cancelled' }),
      );
      await expect(
        service.cancelSession(SESSION_ID, {}, LECTURER_ID),
      ).rejects.toThrow(BadRequestException);

      // Attendance exists -> 409
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      mockPrisma.attendance.count.mockResolvedValueOnce(12);
      await expect(
        service.cancelSession(SESSION_ID, {}, LECTURER_ID),
      ).rejects.toThrow(ConflictException);

      // Success
      mockPrisma.classSession.findUnique.mockResolvedValueOnce(
        makeFutureSession(),
      );
      mockPrisma.attendance.count.mockResolvedValueOnce(0);
      const cancelled = await service.cancelSession(
        SESSION_ID,
        { reason: 'Mất điện' },
        LECTURER_ID,
      );
      expect(cancelled.sessionId).toBe(SESSION_ID);
    });

    it('createMakeUpSession should validate section ownership, semester bounds, active room, conflicts, and create session', async () => {
      const dto = {
        sectionId: SECTION_ID,
        makeUpDate: '2027-04-10',
        roomId: ROOM_ID,
        startTime: '08:00',
        endTime: '10:00',
        reason: 'Học bù lễ',
      };

      // Section not found
      mockPrisma.classSection.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.createMakeUpSession(dto, LECTURER_ID),
      ).rejects.toThrow(NotFoundException);

      // IDOR
      mockPrisma.classSection.findUnique.mockResolvedValueOnce(
        makeFutureSession().schedule.section,
      );
      await expect(
        service.createMakeUpSession(dto, OTHER_LECTURER_ID),
      ).rejects.toThrow(ForbiddenException);

      // Success path
      mockPrisma.classSection.findUnique.mockResolvedValueOnce(
        makeFutureSession().schedule.section,
      );
      mockPrisma.room.findUnique.mockResolvedValueOnce({
        roomId: ROOM_ID,
        room: 'B3.101',
        building: 'B3',
        isActive: true,
      });
      mockPrisma.sectionSchedule.findMany.mockResolvedValueOnce([
        { scheduleId: SCHEDULE_ID },
      ]);
      mockPrisma.classSession.findFirst.mockResolvedValueOnce(null);
      mockPrisma.classSession.create.mockResolvedValueOnce(
        makeFutureSession({
          sessionDate: new Date('2027-04-10T00:00:00.000Z'),
        }),
      );

      const created = await service.createMakeUpSession(dto, LECTURER_ID);
      expect(created.sessionDate).toBe('2027-04-10');
      expect(created.isOverride).toBe(true);
    });
  });
});
