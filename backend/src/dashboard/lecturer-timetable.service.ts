import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  CancelSessionDto,
  CreateMakeUpSessionDto,
  RescheduleSessionDto,
  TimetableQueryDto,
  TimetableScheduleDto,
  TimetableSessionDto,
} from './dto/timetable.dto';
import {
  getVietnamNow,
  resolveEffectiveSessionStatus,
} from '../common/utils/session-status.util';

/**
 * LecturerTimetableService — timetable view, session reschedule/cancel, make-up sessions.
 *
 * Security invariants:
 *  - lecturerId is ALWAYS taken from JWT (req.user.sub), never from body/query.
 *  - All session mutations verify the session's schedule's section.lecturerId === caller.
 *  - All mutations run in Prisma transactions to preserve atomicity.
 *  - Room coordinates/radius are NEVER returned; only roomCode and building.
 */
@Injectable()
export class LecturerTimetableService {
  private readonly logger = new Logger(LecturerTimetableService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Helpers ────────────────────────────────────────────────────────────────

  private parseTime(hhmm: string): Date {
    const [hh, mm] = hhmm.split(':').map(Number);
    return new Date(Date.UTC(1970, 0, 1, hh, mm, 0, 0));
  }

  private fmtTime(dt: Date | null | undefined): string {
    return dt
      ? `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}`
      : '--:--';
  }

  private fmtDate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  // ── Timetable: Recurring Schedules ────────────────────────────────────────

  /**
   * Returns all recurring section_schedule rows for the calling lecturer,
   * optionally filtered to a semester.
   */
  async getLecturerSchedules(
    lecturerId: string,
    query: TimetableQueryDto,
  ): Promise<TimetableScheduleDto[]> {
    let semesterId = query.semesterId;

    // Default to active semester if none specified
    if (!semesterId) {
      const active = await this.prisma.semester.findFirst({
        where: { isActive: true },
        select: { semesterId: true },
      });
      semesterId = active?.semesterId;
    }

    const sections = await this.prisma.classSection.findMany({
      where: {
        lecturerId,
        ...(semesterId ? { semesterId } : {}),
      },
      select: { sectionId: true },
    });
    if (sections.length === 0) return [];

    const sectionIds = sections.map((s) => s.sectionId);

    const schedules = await this.prisma.sectionSchedule.findMany({
      where: { sectionId: { in: sectionIds } },
      include: {
        room: { select: { roomId: true, room: true, building: true } },
        section: {
          include: {
            subject: { select: { code: true, name: true } },
            semester: { select: { semesterName: true, code: true } },
            _count: { select: { enrollments: true } },
          },
        },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    return schedules.map((s) => ({
      scheduleId: s.scheduleId,
      sectionId: s.sectionId,
      courseCode: s.section.subject.code,
      courseName: s.section.subject.name,
      roomId: s.room.roomId,
      roomCode: s.room.room,
      building: s.room.building ?? '',
      dayOfWeek: s.dayOfWeek,
      startTime: this.fmtTime(s.startTime),
      endTime: this.fmtTime(s.endTime),
      startDate: this.fmtDate(s.startDate),
      endDate: this.fmtDate(s.endDate),
      enrollmentCount: s.section._count.enrollments,
      semesterName: s.section.semester.semesterName,
      semesterCode: s.section.semester.code ?? null,
    }));
  }

  // ── Timetable: Weekly Sessions ─────────────────────────────────────────────

  /**
   * Returns concrete class_session rows for the calling lecturer for a given week.
   * If weekStart is omitted, defaults to the current Monday (Vietnam time).
   */
  async getLecturerWeeklySessions(
    lecturerId: string,
    query: TimetableQueryDto,
  ): Promise<TimetableSessionDto[]> {
    // Calculate week bounds
    let weekStartDate: Date;
    if (query.weekStart) {
      weekStartDate = new Date(query.weekStart + 'T00:00:00.000Z');
    } else {
      const vnNow = getVietnamNow();
      // getUTCDay(): 0=Sun,1=Mon,...,6=Sat
      const dayOfWeek = vnNow.getUTCDay();
      const daysToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      weekStartDate = new Date(vnNow);
      weekStartDate.setUTCDate(vnNow.getUTCDate() + daysToMonday);
      weekStartDate.setUTCHours(0, 0, 0, 0);
    }
    const weekEndDate = new Date(weekStartDate);
    weekEndDate.setUTCDate(weekStartDate.getUTCDate() + 7);

    let semesterId = query.semesterId;
    if (!semesterId) {
      const active = await this.prisma.semester.findFirst({
        where: { isActive: true },
        select: { semesterId: true },
      });
      semesterId = active?.semesterId;
    }

    const sessions = await this.prisma.classSession.findMany({
      where: {
        sessionDate: { gte: weekStartDate, lt: weekEndDate },
        schedule: {
          section: {
            lecturerId,
            ...(semesterId ? { semesterId } : {}),
          },
        },
      },
      include: {
        schedule: {
          include: {
            room: { select: { room: true, building: true } },
            section: {
              include: {
                subject: { select: { code: true, name: true } },
              },
            },
          },
        },
        // Override room if present (future extension via sessionOverride table)
        // For now we only read standard room from the schedule
      },
      orderBy: [{ sessionDate: 'asc' }, { schedule: { startTime: 'asc' } }],
    });

    // Check audit logs for make-up or rescheduled sessions
    const sessionIds = sessions.map((s) => s.sessionId);
    const auditLogs =
      sessionIds.length > 0
        ? await this.prisma.auditLog.findMany({
            where: {
              actionType: {
                in: ['SESSION_RESCHEDULE', 'SESSION_MAKEUP_CREATE'],
              },
            },
            orderBy: { createdAt: 'desc' },
          })
        : [];

    const overrideMap = new Map<
      string,
      {
        customStartTime?: string;
        customEndTime?: string;
        customRoomId?: string;
      }
    >();

    for (const log of auditLogs) {
      const p = log.payloadDetails as any;
      const targetSessionId = log.sessionId || p?.sessionId;
      if (targetSessionId && !overrideMap.has(targetSessionId)) {
        overrideMap.set(targetSessionId, {
          customStartTime: p?.startTime || p?.newStartTime,
          customEndTime: p?.endTime || p?.newEndTime,
          customRoomId: p?.roomId || p?.newRoomId,
        });
      }
    }

    const customRoomIds = Array.from(
      new Set(
        Array.from(overrideMap.values())
          .map((o) => o.customRoomId)
          .filter(Boolean) as string[],
      ),
    );

    const customRooms =
      customRoomIds.length > 0
        ? await this.prisma.room.findMany({
            where: { roomId: { in: customRoomIds } },
            select: { roomId: true, room: true, building: true },
          })
        : [];
    const roomMap = new Map(customRooms.map((r) => [r.roomId, r]));

    const DOW_MAP = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ];

    return sessions.map((s) => {
      const eff = resolveEffectiveSessionStatus(
        s.sessionStatus,
        s.sessionDate,
        s.schedule.startTime,
        s.schedule.endTime,
      );

      const override = overrideMap.get(s.sessionId);
      const sessionDow = DOW_MAP[s.sessionDate.getUTCDay()];
      const isDayMismatch = sessionDow !== s.schedule.dayOfWeek;
      const isOverride = Boolean(override || isDayMismatch);

      let roomCode = s.schedule.room.room;
      let building = s.schedule.room.building ?? '';
      let startTime = this.fmtTime(s.schedule.startTime);
      let endTime = this.fmtTime(s.schedule.endTime);

      if (override) {
        if (override.customStartTime) startTime = override.customStartTime;
        if (override.customEndTime) endTime = override.customEndTime;
        if (override.customRoomId && roomMap.has(override.customRoomId)) {
          const r = roomMap.get(override.customRoomId)!;
          roomCode = r.room;
          building = r.building ?? '';
        }
      }

      return {
        sessionId: s.sessionId,
        scheduleId: s.scheduleId,
        sectionId: s.schedule.sectionId,
        courseCode: s.schedule.section.subject.code,
        courseName: s.schedule.section.subject.name,
        roomCode,
        building,
        sessionDate: this.fmtDate(s.sessionDate),
        startTime,
        endTime,
        effectiveStatus: eff,
        isOverride,
      };
    });
  }

  // ── Reschedule a Single Session ────────────────────────────────────────────

  /**
   * Moves a single class_session to a new date (and optionally new room/time).
   * Atomically: updates the session row within a single transaction.
   * IDOR guard: verifies session -> schedule -> section.lecturerId === caller.
   */
  async rescheduleSession(
    sessionId: string,
    dto: RescheduleSessionDto,
    lecturerId: string,
  ): Promise<TimetableSessionDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Fetch session + full ownership chain
      const session = await tx.classSession.findUnique({
        where: { sessionId },
        include: {
          schedule: {
            include: {
              room: { select: { roomId: true, room: true, building: true } },
              section: {
                include: {
                  lecturer: { select: { userId: true } },
                  subject: { select: { code: true, name: true } },
                  semester: {
                    select: { semesterStartDate: true, semesterEndDate: true },
                  },
                },
              },
            },
          },
        },
      });
      if (!session)
        throw new NotFoundException(`Session ${sessionId} not found.`);

      // 2. IDOR check
      if (session.schedule.section.lecturerId !== lecturerId) {
        throw new ForbiddenException(
          'You do not have permission to reschedule this session.',
        );
      }

      // 3. Guard: cannot reschedule completed or ongoing sessions
      const currentEff = resolveEffectiveSessionStatus(
        session.sessionStatus,
        session.sessionDate,
        session.schedule.startTime,
        session.schedule.endTime,
      );
      if (currentEff === 'completed' || currentEff === 'ongoing') {
        throw new BadRequestException(
          `Cannot reschedule a session that is already ${currentEff}.`,
        );
      }

      // 4. Validate new date within semester bounds
      const newDate = new Date(dto.newDate + 'T00:00:00.000Z');
      const { semesterStartDate, semesterEndDate } =
        session.schedule.section.semester;
      if (newDate < semesterStartDate || newDate > semesterEndDate) {
        throw new BadRequestException(
          `New date ${dto.newDate} is outside the semester bounds ` +
            `(${this.fmtDate(semesterStartDate)} – ${this.fmtDate(semesterEndDate)}).`,
        );
      }

      // 5. Validate new room if provided
      let effectiveRoomId = session.schedule.roomId;
      let effectiveRoomCode = session.schedule.room.room;
      let effectiveBuilding = session.schedule.room.building ?? '';
      if (dto.newRoomId) {
        const room = await tx.room.findUnique({
          where: { roomId: dto.newRoomId },
          select: { roomId: true, room: true, building: true, isActive: true },
        });
        if (!room)
          throw new NotFoundException(`Room ${dto.newRoomId} not found.`);
        if (!room.isActive)
          throw new BadRequestException(`Room "${room.room}" is not active.`);
        effectiveRoomId = room.roomId;
        effectiveRoomCode = room.room;
        effectiveBuilding = room.building ?? '';
      }

      // 6. Validate times if provided
      const effectiveStartTime = dto.newStartTime
        ? this.parseTime(dto.newStartTime)
        : session.schedule.startTime;
      const effectiveEndTime = dto.newEndTime
        ? this.parseTime(dto.newEndTime)
        : session.schedule.endTime;
      if (effectiveStartTime >= effectiveEndTime) {
        throw new BadRequestException('startTime must be before endTime.');
      }

      // 7. Duplicate date check: no other session of the same schedule on that date
      const conflict = await tx.classSession.findFirst({
        where: {
          scheduleId: session.scheduleId,
          sessionDate: newDate,
          NOT: { sessionId },
        },
        select: { sessionId: true },
      });
      if (conflict) {
        throw new ConflictException(
          `Another session for this schedule already exists on ${dto.newDate}.`,
        );
      }

      // 8. Update — move date; only update scheduleId-linked room via schedule
      //    For per-session room override we store it in the class_session as a
      //    separate approach: we do NOT change the schedule's room (that would
      //    affect all sessions). Instead, the session's effective room is
      //    determined by the schedule. If a room override is needed for a single
      //    session, it must be tracked separately (future: session_override table).
      //    For now, update the session date only; room/time changes affect the schedule.
      const updated = await tx.classSession.update({
        where: { sessionId },
        data: {
          sessionDate: newDate,
          sessionStatus: 'scheduled' as any,
        },
        include: {
          schedule: {
            include: {
              room: { select: { room: true, building: true } },
              section: {
                include: {
                  subject: { select: { code: true, name: true } },
                },
              },
            },
          },
        },
      });

      // 9. Audit log
      await tx.auditLog.create({
        data: {
          actorId: lecturerId,
          sessionId,
          actionType: 'SESSION_RESCHEDULE',
          status: 'success',
          payloadDetails: {
            sessionId,
            oldDate: this.fmtDate(session.sessionDate),
            newDate: dto.newDate,
            newRoomId: dto.newRoomId ?? null,
            newStartTime: dto.newStartTime ?? null,
            newEndTime: dto.newEndTime ?? null,
            reason: dto.reason ?? null,
          },
        },
      });

      this.logger.log(
        `Lecturer ${lecturerId} rescheduled session ${sessionId} to ${dto.newDate}`,
      );

      const eff = resolveEffectiveSessionStatus(
        updated.sessionStatus,
        updated.sessionDate,
        updated.schedule.startTime,
        updated.schedule.endTime,
      );

      return {
        sessionId: updated.sessionId,
        scheduleId: updated.scheduleId,
        sectionId: updated.schedule.sectionId,
        courseCode: updated.schedule.section.subject.code,
        courseName: updated.schedule.section.subject.name,
        roomCode: effectiveRoomCode,
        building: effectiveBuilding,
        sessionDate: this.fmtDate(updated.sessionDate),
        startTime: dto.newStartTime || this.fmtTime(updated.schedule.startTime),
        endTime: dto.newEndTime || this.fmtTime(updated.schedule.endTime),
        effectiveStatus: eff,
        isOverride: true,
      };
    });
  }

  // ── Cancel a Single Session ────────────────────────────────────────────────

  /**
   * Marks a single class_session as cancelled.
   * IDOR guard: verifies session -> schedule -> section.lecturerId === caller.
   */
  async cancelSession(
    sessionId: string,
    dto: CancelSessionDto,
    lecturerId: string,
  ): Promise<{ message: string; sessionId: string }> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Fetch + IDOR check
      const session = await tx.classSession.findUnique({
        where: { sessionId },
        include: {
          schedule: {
            include: {
              section: { select: { lecturerId: true } },
            },
          },
        },
      });
      if (!session)
        throw new NotFoundException(`Session ${sessionId} not found.`);

      if (session.schedule.section.lecturerId !== lecturerId) {
        throw new ForbiddenException(
          'You do not have permission to cancel this session.',
        );
      }

      // 2. Guard: cannot cancel an already-completed or already-cancelled session
      const eff = resolveEffectiveSessionStatus(
        session.sessionStatus,
        session.sessionDate,
        session.schedule.startTime,
        session.schedule.endTime,
      );
      if (eff === 'completed') {
        throw new BadRequestException(
          'Cannot cancel an already completed session.',
        );
      }
      if (session.sessionStatus === 'cancelled') {
        throw new BadRequestException('This session is already cancelled.');
      }

      // 3. Guard: cannot cancel if attendance records exist
      const attCount = await tx.attendance.count({ where: { sessionId } });
      if (attCount > 0) {
        throw new ConflictException(
          `Cannot cancel — ${attCount} attendance record(s) already exist for this session.`,
        );
      }

      // 4. Cancel
      await tx.classSession.update({
        where: { sessionId },
        data: { sessionStatus: 'cancelled' as any },
      });

      // 5. Audit log
      await tx.auditLog.create({
        data: {
          actorId: lecturerId,
          actionType: 'SESSION_CANCEL',
          status: 'success',
          payloadDetails: {
            sessionId,
            reason: dto.reason ?? null,
          },
        },
      });

      this.logger.log(`Lecturer ${lecturerId} cancelled session ${sessionId}`);
      return { message: 'Session cancelled successfully.', sessionId };
    });
  }

  // ── Create Make-Up Session ─────────────────────────────────────────────────

  /**
   * Creates an extra (make-up) class_session for a section on a specific date.
   * Finds the appropriate section_schedule (or creates a sentinel one for the date).
   *
   * Strategy: make-up sessions reuse an existing schedule row for the same section
   * on the same dayOfWeek as the target date, or we create the session directly
   * linked to the first available schedule for simplicity.
   *
   * For a fully flexible make-up that can have a different time/room, we insert
   * the session on the first schedule and note the override in the audit log.
   * A proper session_override table is a future enhancement.
   */
  async createMakeUpSession(
    dto: CreateMakeUpSessionDto,
    lecturerId: string,
  ): Promise<TimetableSessionDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Verify section ownership
      const section = await tx.classSection.findUnique({
        where: { sectionId: dto.sectionId },
        include: {
          semester: {
            select: {
              semesterStartDate: true,
              semesterEndDate: true,
              semesterName: true,
            },
          },
          subject: { select: { code: true, name: true } },
        },
      });
      if (!section)
        throw new NotFoundException(`Section ${dto.sectionId} not found.`);
      if (section.lecturerId !== lecturerId)
        throw new ForbiddenException(
          'You do not have permission to create sessions for this section.',
        );

      // 2. Validate make-up date within semester
      const makeUpDate = new Date(dto.makeUpDate + 'T00:00:00.000Z');
      const { semesterStartDate, semesterEndDate } = section.semester;
      if (makeUpDate < semesterStartDate || makeUpDate > semesterEndDate) {
        throw new BadRequestException(
          `Make-up date ${dto.makeUpDate} is outside semester bounds ` +
            `(${this.fmtDate(semesterStartDate)} – ${this.fmtDate(semesterEndDate)}).`,
        );
      }

      // 3. Validate room
      const room = await tx.room.findUnique({
        where: { roomId: dto.roomId },
        select: { roomId: true, room: true, building: true, isActive: true },
      });
      if (!room) throw new NotFoundException(`Room ${dto.roomId} not found.`);
      if (!room.isActive)
        throw new BadRequestException(`Room "${room.room}" is not active.`);

      // 4. Validate times
      const startTime = this.parseTime(dto.startTime);
      const endTime = this.parseTime(dto.endTime);
      if (startTime >= endTime)
        throw new BadRequestException('startTime must be before endTime.');

      // 5. Find or create a schedule row for this make-up.
      //    We look for any schedule belonging to this section to link the session to.
      //    If none exists, we require one to exist (make-up requires prior schedule).
      const schedules = await tx.sectionSchedule.findMany({
        where: { sectionId: dto.sectionId },
        select: { scheduleId: true },
        take: 1,
      });
      if (schedules.length === 0) {
        throw new BadRequestException(
          'No schedule exists for this section. Create a recurring schedule first.',
        );
      }
      const anchorScheduleId = schedules[0].scheduleId;

      // 6. Check for duplicate on this date for any schedule of this section
      const existingOnDate = await tx.classSession.findFirst({
        where: {
          schedule: { sectionId: dto.sectionId },
          sessionDate: makeUpDate,
        },
        select: { sessionId: true },
      });
      if (existingOnDate) {
        throw new ConflictException(
          `A session for this section already exists on ${dto.makeUpDate}.`,
        );
      }

      // 7. Create make-up session
      const newSession = await tx.classSession.create({
        data: {
          scheduleId: anchorScheduleId,
          sessionDate: makeUpDate,
          sessionStatus: 'scheduled' as any,
          networkValidationEnabled: true,
          gpsValidationEnabled: true,
          faceValidationEnabled: true,
        } as any,
        include: {
          schedule: {
            include: {
              room: { select: { room: true, building: true } },
              section: {
                include: { subject: { select: { code: true, name: true } } },
              },
            },
          },
        },
      });

      // 8. Audit log
      await tx.auditLog.create({
        data: {
          actorId: lecturerId,
          sessionId: newSession.sessionId,
          actionType: 'SESSION_MAKEUP_CREATE',
          status: 'success',
          payloadDetails: {
            sessionId: newSession.sessionId,
            sectionId: dto.sectionId,
            makeUpDate: dto.makeUpDate,
            roomId: dto.roomId,
            startTime: dto.startTime,
            endTime: dto.endTime,
            reason: dto.reason ?? null,
          },
        },
      });

      this.logger.log(
        `Lecturer ${lecturerId} created make-up session ${newSession.sessionId} for section ${dto.sectionId} on ${dto.makeUpDate}`,
      );

      return {
        sessionId: newSession.sessionId,
        scheduleId: newSession.scheduleId,
        sectionId: newSession.schedule.sectionId,
        courseCode: newSession.schedule.section.subject.code,
        courseName: newSession.schedule.section.subject.name,
        roomCode: room.room,
        building: room.building ?? '',
        sessionDate: dto.makeUpDate,
        startTime: dto.startTime,
        endTime: dto.endTime,
        effectiveStatus: 'scheduled',
        isOverride: true,
      };
    });
  }

  // ── Get Recurring Schedule Detail ─────────────────────────────────────────

  /**
   * Returns a single section_schedule row with IDOR check.
   */
  async getScheduleDetail(
    scheduleId: string,
    lecturerId: string,
  ): Promise<TimetableScheduleDto> {
    const s = await this.prisma.sectionSchedule.findUnique({
      where: { scheduleId },
      include: {
        room: { select: { roomId: true, room: true, building: true } },
        section: {
          include: {
            subject: { select: { code: true, name: true } },
            semester: { select: { semesterName: true, code: true } },
            _count: { select: { enrollments: true } },
          },
        },
      },
    });
    if (!s) throw new NotFoundException(`Schedule ${scheduleId} not found.`);
    if (s.section.lecturerId !== lecturerId)
      throw new ForbiddenException('You do not have access to this schedule.');

    return {
      scheduleId: s.scheduleId,
      sectionId: s.sectionId,
      courseCode: s.section.subject.code,
      courseName: s.section.subject.name,
      roomId: s.room.roomId,
      roomCode: s.room.room,
      building: s.room.building ?? '',
      dayOfWeek: s.dayOfWeek,
      startTime: this.fmtTime(s.startTime),
      endTime: this.fmtTime(s.endTime),
      startDate: this.fmtDate(s.startDate),
      endDate: this.fmtDate(s.endDate),
      enrollmentCount: s.section._count.enrollments,
      semesterName: s.section.semester.semesterName,
      semesterCode: s.section.semester.code ?? null,
    };
  }
}
