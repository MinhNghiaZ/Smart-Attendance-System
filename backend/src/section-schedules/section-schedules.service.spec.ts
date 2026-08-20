import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { SectionSchedulesService } from './section-schedules.service';
import { CreateSectionScheduleDto } from './dto/create-section-schedule.dto';
import { DayOfWeek } from '../generated/prisma/client';

// ── Mock Prisma ────────────────────────────────────────────────────────────────

const mockPrisma = {
  classSection: { findUnique: jest.fn() },
  sectionSchedule: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  room: { findUnique: jest.fn() },
  classSession: { count: jest.fn() },
  attendance: { count: jest.fn() },
  auditLog: { create: jest.fn() },
  $transaction: jest.fn(),
};

// ── Fixtures ───────────────────────────────────────────────────────────────────

const ADMIN_ID = 'admin-uuid';
const LECTURER_ID = 'lecturer-uuid';
const SECTION_ID = 'section-uuid';
const ROOM_ID = 'room-uuid';
const SCHEDULE_ID = 'schedule-uuid';

const activeRoom = { roomId: ROOM_ID, room: 'B4-101', isActive: true };
const activeSemester = {
  semesterId: 'sem-1',
  semesterStartDate: new Date('2026-02-01'),
  semesterEndDate: new Date('2026-06-15'),
};
const sectionWithLecturer = {
  sectionId: SECTION_ID,
  lecturerId: LECTURER_ID,
  semester: activeSemester,
  lecturer: { userId: LECTURER_ID, fullName: 'Dr. Nguyen' },
};

const baseDto: CreateSectionScheduleDto = {
  sectionId: SECTION_ID,
  roomId: ROOM_ID,
  dayOfWeek: DayOfWeek.Monday,
  startTime: '07:30',
  endTime: '09:30',
  startDate: '2026-02-01',
  endDate: '2026-06-15',
};

const scheduleRow = {
  scheduleId: SCHEDULE_ID,
  sectionId: SECTION_ID,
  roomId: ROOM_ID,
  dayOfWeek: DayOfWeek.Monday,
  startTime: new Date('1970-01-01T00:30:00Z'),
  endTime: new Date('1970-01-01T02:30:00Z'),
  startDate: new Date('2026-02-01'),
  endDate: new Date('2026-06-15'),
  room: { room: 'B4-101' },
  section: {
    lecturerId: LECTURER_ID,
    subject: { code: 'CS101' },
    lecturer: { fullName: 'Dr. Nguyen' },
  },
};

// ── Test Suite ─────────────────────────────────────────────────────────────────

describe('SectionSchedulesService', () => {
  let service: SectionSchedulesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SectionSchedulesService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<SectionSchedulesService>(SectionSchedulesService);
    jest.clearAllMocks();
  });

  // ── createSchedule ─────────────────────────────────────────────────────────

  describe('createSchedule', () => {
    it('should create a schedule successfully (no conflicts)', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue(sectionWithLecturer),
          },
          room: { findUnique: jest.fn().mockResolvedValue(activeRoom) },
          sectionSchedule: {
            findMany: jest.fn().mockResolvedValue([]), // no conflicts
            create: jest.fn().mockResolvedValue(scheduleRow),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      const result = await service.createSchedule(baseDto, ADMIN_ID, 'admin');
      expect(result.scheduleId).toBe(SCHEDULE_ID);
      expect(result.roomCode).toBe('B4-101');
    });

    it('should throw NotFoundException when section not found', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: { findUnique: jest.fn().mockResolvedValue(null) },
          room: { findUnique: jest.fn() },
          sectionSchedule: { findMany: jest.fn(), create: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      await expect(
        service.createSchedule(baseDto, ADMIN_ID, 'admin'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when lecturer does not own section', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue({
              ...sectionWithLecturer,
              lecturerId: 'other-lec',
            }),
          },
          room: { findUnique: jest.fn() },
          sectionSchedule: { findMany: jest.fn(), create: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      await expect(
        service.createSchedule(baseDto, LECTURER_ID, 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException when startTime >= endTime', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue(sectionWithLecturer),
          },
          room: { findUnique: jest.fn().mockResolvedValue(activeRoom) },
          sectionSchedule: {
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn(),
          },
          auditLog: { create: jest.fn() },
        }),
      );
      await expect(
        service.createSchedule(
          { ...baseDto, startTime: '09:30', endTime: '07:30' },
          ADMIN_ID,
          'admin',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when date range outside semester bounds', async () => {
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue(sectionWithLecturer),
          },
          room: { findUnique: jest.fn().mockResolvedValue(activeRoom) },
          sectionSchedule: {
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn(),
          },
          auditLog: { create: jest.fn() },
        }),
      );
      await expect(
        service.createSchedule(
          { ...baseDto, startDate: '2025-01-01', endDate: '2026-06-15' },
          ADMIN_ID,
          'admin',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException with aggregated conflicts for room + lecturer overlap', async () => {
      const conflictRow = {
        roomId: ROOM_ID, // matches → room conflict
        sectionId: 'other-section',
        section: {
          lecturerId: LECTURER_ID, // matches → lecturer conflict
          subject: { code: 'CS201' },
          lecturer: { fullName: 'Dr. Nguyen' },
        },
        room: { room: 'B4-101' },
      };

      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue(sectionWithLecturer),
          },
          room: { findUnique: jest.fn().mockResolvedValue(activeRoom) },
          sectionSchedule: {
            findMany: jest.fn().mockResolvedValue([conflictRow]),
            create: jest.fn(),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      try {
        await service.createSchedule(baseDto, ADMIN_ID, 'admin');
        fail('Expected ConflictException');
      } catch (err: any) {
        expect(err).toBeInstanceOf(ConflictException);
        // Both room and lecturer conflicts should be in the aggregated list
        expect(err.getResponse().conflicts.length).toBeGreaterThanOrEqual(2);
      }
    });
  });

  // ── Overlap engine: adjacent classes ──────────────────────────────────────

  describe('detectConflicts — adjacent classes', () => {
    it('should NOT flag adjacent classes (09:00-10:00 vs 10:00-11:00) as conflict', async () => {
      // Existing: 09:00–10:00; New: 10:00–11:00 on same day, same room
      const adjacentExisting = {
        roomId: ROOM_ID,
        sectionId: 'other-section',
        startTime: new Date('1970-01-01T09:00:00Z'),
        endTime: new Date('1970-01-01T10:00:00Z'),
        section: {
          lecturerId: 'other-lec',
          subject: { code: 'CS201' },
          lecturer: { fullName: 'Dr. X' },
        },
        room: { room: 'B4-101' },
      };

      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          classSection: {
            findUnique: jest.fn().mockResolvedValue(sectionWithLecturer),
          },
          room: { findUnique: jest.fn().mockResolvedValue(activeRoom) },
          sectionSchedule: {
            // No rows returned (adjacent — strict lt/gt does not match)
            findMany: jest.fn().mockResolvedValue([]),
            create: jest.fn().mockResolvedValue({
              ...scheduleRow,
              startTime: new Date('1970-01-01T10:00:00Z'),
              endTime: new Date('1970-01-01T11:00:00Z'),
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );

      // Should not throw — adjacent classes are allowed
      await expect(
        service.createSchedule(
          { ...baseDto, startTime: '10:00', endTime: '11:00' },
          ADMIN_ID,
          'admin',
        ),
      ).resolves.not.toThrow();
    });
  });

  // ── deleteSchedule ─────────────────────────────────────────────────────────

  describe('deleteSchedule', () => {
    it('should throw ConflictException when attendance records exist', async () => {
      mockPrisma.sectionSchedule.findUnique.mockResolvedValue(scheduleRow);
      mockPrisma.attendance.count.mockResolvedValue(5);
      await expect(
        service.deleteSchedule(SCHEDULE_ID, ADMIN_ID, 'admin'),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ForbiddenException when lecturer does not own the schedule', async () => {
      mockPrisma.sectionSchedule.findUnique.mockResolvedValue({
        ...scheduleRow,
        section: { lecturerId: 'other-lec' },
      });
      mockPrisma.attendance.count.mockResolvedValue(0);
      await expect(
        service.deleteSchedule(SCHEDULE_ID, LECTURER_ID, 'lecturer'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should delete successfully when no attendance records exist and actor owns section', async () => {
      mockPrisma.sectionSchedule.findUnique.mockResolvedValue(scheduleRow);
      mockPrisma.attendance.count.mockResolvedValue(0);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          sectionSchedule: { delete: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      const result = await service.deleteSchedule(
        SCHEDULE_ID,
        LECTURER_ID,
        'lecturer',
      );
      expect(result.deletedScheduleId).toBe(SCHEDULE_ID);
    });
  });
});
