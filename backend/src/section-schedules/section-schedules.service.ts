import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateSectionScheduleDto } from './dto/create-section-schedule.dto';
import { UpdateSectionScheduleDto } from './dto/update-section-schedule.dto';
import {
  DeleteSectionScheduleResponseDto,
  SectionScheduleResponseDto,
} from './dto/section-schedule-response.dto';

/**
 * SectionSchedulesService — CRUD for section_schedule.
 *
 * Key invariants:
 *  - lecturerId is ALWAYS resolved server-side via class_section.lecturerId.
 *    It is NEVER accepted from client input.
 *  - Overlap detection covers room conflict, lecturer conflict, and
 *    same-section internal conflict simultaneously (aggregated, not short-circuited).
 *  - Adjacent classes (e.g. 09:00–10:00 and 10:00–11:00) are permitted (strict inequality).
 *  - DELETE is blocked if class_session rows already reference the schedule (pre-check).
 *  - Ownership: Lecturer can only manage schedules belonging to their own sections.
 */
@Injectable()
export class SectionSchedulesService {
  private readonly logger = new Logger(SectionSchedulesService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Helpers ────────────────────────────────────────────────────────────────

  /**
   * Parse "HH:mm" string to a JavaScript Date with UTC epoch date (1970-01-01).
   * This matches the seed script's toTime() helper and PostgreSQL TIME storage.
   */
  private parseTime(hhmm: string): Date {
    const [hh, mm] = hhmm.split(':').map(Number);
    return new Date(Date.UTC(1970, 0, 1, hh, mm, 0, 0));
  }

  /**
   * Format a Date (TIME column value) back to "HH:mm" for the response.
   */
  private formatTime(d: Date): string {
    const hh = d.getUTCHours().toString().padStart(2, '0');
    const mm = d.getUTCMinutes().toString().padStart(2, '0');
    return `${hh}:${mm}`;
  }

  // ── Overlap Detection ───────────────────────────────────────────────────────

  /**
   * Detect ALL schedule conflicts simultaneously.
   *
   * Checks:
   *   1. Room conflict     — same room booked at the same day/time/date-range.
   *   2. Lecturer conflict — same lecturer teaching another section at the same day/time/date-range.
   *   3. Section conflict  — same section already has a slot at the same day/time/date-range.
   *
   * Adjacent classes (start of B === end of A) are explicitly ALLOWED (strict inequality).
   * Returns a list of conflict detail strings. Caller throws ConflictException if non-empty.
   *
   * @param tx          - Prisma transaction client (or this.prisma directly).
   * @param roomId      - Room UUID to check.
   * @param sectionId   - Section UUID to check (for internal conflict + lecturer resolution).
   * @param lecturerId  - Resolved server-side from class_section (never from client).
   * @param dayOfWeek   - Day of week enum value.
   * @param startTime   - Parsed start time Date.
   * @param endTime     - Parsed end time Date.
   * @param startDate   - Date range start.
   * @param endDate     - Date range end.
   * @param excludeScheduleId - Existing schedule_id to exclude (used on updates).
   */
  private async detectConflicts(
    tx: typeof this.prisma,
    roomId: string,
    sectionId: string,
    lecturerId: string,
    dayOfWeek: string,
    startTime: Date,
    endTime: Date,
    startDate: Date,
    endDate: Date,
    excludeScheduleId?: string,
  ): Promise<string[]> {
    const overlapping = await tx.sectionSchedule.findMany({
      where: {
        dayOfWeek: dayOfWeek as any,
        startDate: { lte: endDate },
        endDate: { gte: startDate },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
        ...(excludeScheduleId
          ? { NOT: { scheduleId: excludeScheduleId } }
          : {}),
        OR: [{ roomId }, { section: { lecturerId } }, { sectionId }],
      },
      include: {
        room: { select: { room: true } },
        section: {
          include: {
            lecturer: { select: { fullName: true } },
            subject: { select: { code: true } },
          },
        },
      },
    });

    const conflicts: string[] = [];
    for (const match of overlapping) {
      if (match.roomId === roomId) {
        conflicts.push(
          `Room "${match.room.room}" is already occupied on ${dayOfWeek} during this time window.`,
        );
      }
      if (match.section.lecturerId === lecturerId) {
        conflicts.push(
          `Lecturer "${match.section.lecturer.fullName}" is already assigned to section ` +
            `"${match.section.subject.code}" on ${dayOfWeek} during this time window.`,
        );
      }
      if (match.sectionId === sectionId) {
        conflicts.push(
          `This section already has a scheduled slot on ${dayOfWeek} during this time window.`,
        );
      }
    }

    // Deduplicate identical messages (can arise when one row triggers multiple conditions)
    return [...new Set(conflicts)];
  }

  // ── Create Schedule ─────────────────────────────────────────────────────────

  async createSchedule(
    dto: CreateSectionScheduleDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<SectionScheduleResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Resolve class section + server-side lecturerId
      const section = await tx.classSection.findUnique({
        where: { sectionId: dto.sectionId },
        include: {
          semester: true,
          lecturer: { select: { userId: true, fullName: true } },
        },
      });
      if (!section) {
        throw new NotFoundException(
          `Class section ${dto.sectionId} not found.`,
        );
      }

      // 2. Ownership check for lecturer
      if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
        throw new ForbiddenException(
          'You do not have permission to add schedules to this section.',
        );
      }

      // 3. Validate room
      const room = await tx.room.findUnique({ where: { roomId: dto.roomId } });
      if (!room) throw new NotFoundException(`Room ${dto.roomId} not found.`);
      if (!room.isActive)
        throw new BadRequestException(`Room "${room.room}" is not active.`);

      // 4. Parse and validate times
      const startTime = this.parseTime(dto.startTime);
      const endTime = this.parseTime(dto.endTime);
      if (startTime >= endTime) {
        throw new BadRequestException('startTime must be before endTime.');
      }

      // 5. Parse and validate dates
      const startDate = new Date(dto.startDate);
      const endDate = new Date(dto.endDate);
      if (endDate < startDate) {
        throw new BadRequestException('endDate must be on or after startDate.');
      }

      // 6. Validate dates are within semester bounds
      const semStart = section.semester.semesterStartDate;
      const semEnd = section.semester.semesterEndDate;
      if (startDate < semStart || endDate > semEnd) {
        throw new BadRequestException(
          `Schedule date range (${dto.startDate} – ${dto.endDate}) must be within ` +
            `semester bounds (${semStart.toISOString().split('T')[0]} – ${semEnd.toISOString().split('T')[0]}).`,
        );
      }

      // 7. Overlap detection (multi-conflict aggregation)
      const conflicts = await this.detectConflicts(
        tx as any,
        dto.roomId,
        dto.sectionId,
        section.lecturerId, // resolved server-side
        dto.dayOfWeek,
        startTime,
        endTime,
        startDate,
        endDate,
      );
      if (conflicts.length > 0) {
        throw new ConflictException({
          message: 'Schedule conflicts detected.',
          conflicts,
        });
      }

      // 8. Create schedule
      const schedule = await tx.sectionSchedule.create({
        data: {
          sectionId: dto.sectionId,
          roomId: dto.roomId,
          dayOfWeek: dto.dayOfWeek,
          startTime,
          endTime,
          startDate,
          endDate,
        },
        include: { room: { select: { room: true } } },
      });

      // 9. Audit log
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'SECTION_SCHEDULE_CREATE',
          status: 'success',
          payloadDetails: {
            scheduleId: schedule.scheduleId,
            sectionId: dto.sectionId,
            roomId: dto.roomId,
            dayOfWeek: dto.dayOfWeek,
            startTime: dto.startTime,
            endTime: dto.endTime,
            startDate: dto.startDate,
            endDate: dto.endDate,
          },
        },
      });

      this.logger.log(
        `Actor ${actorId} created schedule ${schedule.scheduleId} for section ${dto.sectionId}`,
      );
      return this.mapSchedule(schedule, schedule.room.room);
    });
  }

  // ── Get Schedules by Section ────────────────────────────────────────────────

  async getSchedulesBySection(
    sectionId: string,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<SectionScheduleResponseDto[]> {
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId },
      include: {
        enrollments: {
          where: { studentId: actorId },
          select: { enrollmentId: true },
        },
      },
    });
    if (!section)
      throw new NotFoundException(`Class section ${sectionId} not found.`);

    // Ownership / enrollment check
    if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
      throw new ForbiddenException('You do not have access to this section.');
    }
    if (actorRole === 'student' && section.enrollments.length === 0) {
      throw new ForbiddenException('You are not enrolled in this section.');
    }

    const schedules = await this.prisma.sectionSchedule.findMany({
      where: { sectionId },
      include: { room: { select: { room: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    return schedules.map((s) => this.mapSchedule(s, s.room.room));
  }

  // ── Update Schedule ─────────────────────────────────────────────────────────

  async updateSchedule(
    scheduleId: string,
    dto: UpdateSectionScheduleDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<SectionScheduleResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Fetch existing schedule with section + semester + room
      const existing = await tx.sectionSchedule.findUnique({
        where: { scheduleId },
        include: {
          room: { select: { room: true } },
          section: {
            include: {
              semester: true,
              lecturer: { select: { userId: true, fullName: true } },
            },
          },
        },
      });
      if (!existing)
        throw new NotFoundException(`Schedule ${scheduleId} not found.`);

      // 2. Ownership check for lecturer (server-side)
      if (actorRole === 'lecturer' && existing.section.lecturerId !== actorId) {
        throw new ForbiddenException(
          'You do not have permission to update this schedule.',
        );
      }

      // 3. Validate new room if provided
      let roomCode = existing.room.room;
      if (dto.roomId) {
        const room = await tx.room.findUnique({
          where: { roomId: dto.roomId },
        });
        if (!room) throw new NotFoundException(`Room ${dto.roomId} not found.`);
        if (!room.isActive)
          throw new BadRequestException(`Room "${room.room}" is not active.`);
        roomCode = room.room;
      }

      // 4. Resolve effective values (merge patch)
      const effectiveRoomId = dto.roomId ?? existing.roomId;
      const effectiveDayOfWeek = dto.dayOfWeek ?? existing.dayOfWeek;
      const effectiveStartTime = dto.startTime
        ? this.parseTime(dto.startTime)
        : existing.startTime;
      const effectiveEndTime = dto.endTime
        ? this.parseTime(dto.endTime)
        : existing.endTime;
      const effectiveStartDate = dto.startDate
        ? new Date(dto.startDate)
        : existing.startDate;
      const effectiveEndDate = dto.endDate
        ? new Date(dto.endDate)
        : existing.endDate;

      // 5. Validate effective times
      if (effectiveStartTime >= effectiveEndTime) {
        throw new BadRequestException('startTime must be before endTime.');
      }
      if (effectiveEndDate < effectiveStartDate) {
        throw new BadRequestException('endDate must be on or after startDate.');
      }

      // 6. Semester bounds check
      const semStart = existing.section.semester.semesterStartDate;
      const semEnd = existing.section.semester.semesterEndDate;
      if (effectiveStartDate < semStart || effectiveEndDate > semEnd) {
        throw new BadRequestException(
          `Schedule date range must be within semester bounds ` +
            `(${semStart.toISOString().split('T')[0]} – ${semEnd.toISOString().split('T')[0]}).`,
        );
      }

      // 7. Overlap detection (exclude current schedule)
      const conflicts = await this.detectConflicts(
        tx as any,
        effectiveRoomId,
        existing.sectionId,
        existing.section.lecturerId, // resolved server-side
        effectiveDayOfWeek,
        effectiveStartTime,
        effectiveEndTime,
        effectiveStartDate,
        effectiveEndDate,
        scheduleId, // exclude self
      );
      if (conflicts.length > 0) {
        throw new ConflictException({
          message: 'Schedule conflicts detected.',
          conflicts,
        });
      }

      // 8. Update
      const updated = await tx.sectionSchedule.update({
        where: { scheduleId },
        data: {
          ...(dto.roomId && { roomId: dto.roomId }),
          ...(dto.dayOfWeek && { dayOfWeek: dto.dayOfWeek }),
          ...(dto.startTime && { startTime: effectiveStartTime }),
          ...(dto.endTime && { endTime: effectiveEndTime }),
          ...(dto.startDate && { startDate: effectiveStartDate }),
          ...(dto.endDate && { endDate: effectiveEndDate }),
        },
        include: { room: { select: { room: true } } },
      });

      // 9. Audit log
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'SECTION_SCHEDULE_UPDATE',
          status: 'success',
          payloadDetails: {
            scheduleId,
            sectionId: existing.sectionId,
            updatedFields: Object.keys(dto).filter(
              (k) => (dto as any)[k] !== undefined,
            ),
          },
        },
      });

      this.logger.log(`Actor ${actorId} updated schedule ${scheduleId}`);
      return this.mapSchedule(updated, updated.room.room);
    });
  }

  // ── Delete Schedule ─────────────────────────────────────────────────────────

  async deleteSchedule(
    scheduleId: string,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<DeleteSectionScheduleResponseDto> {
    // 1. Fetch schedule with section (for ownership check)
    const schedule = await this.prisma.sectionSchedule.findUnique({
      where: { scheduleId },
      include: {
        section: { select: { lecturerId: true } },
      },
    });
    if (!schedule)
      throw new NotFoundException(`Schedule ${scheduleId} not found.`);

    // 2. Ownership check for lecturer
    if (actorRole === 'lecturer' && schedule.section.lecturerId !== actorId) {
      throw new ForbiddenException(
        'You do not have permission to delete this schedule.',
      );
    }

    // 3. Pre-check: block if attendance records exist for sessions of this schedule
    const attendanceCount = await this.prisma.attendance.count({
      where: { session: { scheduleId } },
    });
    if (attendanceCount > 0) {
      throw new ConflictException(
        `Cannot delete schedule — ${attendanceCount} attendance record(s) exist for its sessions.`,
      );
    }

    // 4. Delete + audit in transaction
    await this.prisma.$transaction(async (tx) => {
      await tx.sectionSchedule.delete({ where: { scheduleId } });
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'SECTION_SCHEDULE_DELETE',
          status: 'success',
          payloadDetails: {
            deletedScheduleId: scheduleId,
            sectionId: schedule.sectionId,
          },
        },
      });
    });

    this.logger.log(`Actor ${actorId} deleted schedule ${scheduleId}`);
    return {
      message: 'Section schedule permanently deleted.',
      deletedScheduleId: scheduleId,
    };
  }
  // ── Generate Sessions ──────────────────────────────────────────────────────

  async generateSessions(
    scheduleId: string,
    actorId: string,
    actorRole: 'admin' | 'lecturer',
  ): Promise<{ generatedCount: number }> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Find schedule with section and semester
      const schedule = await tx.sectionSchedule.findUnique({
        where: { scheduleId },
        include: {
          section: {
            include: { semester: true },
          },
        },
      });

      if (!schedule) {
        throw new NotFoundException(`Schedule ${scheduleId} not found.`);
      }

      if (actorRole === 'lecturer' && schedule.section.lecturerId !== actorId) {
        throw new ForbiddenException(
          'You do not have permission to manage sessions for this section.',
        );
      }

      // 2. Check if sessions already exist
      const existingCount = await tx.classSession.count({
        where: { scheduleId },
      });

      if (existingCount > 0) {
        throw new ConflictException(
          `Sessions have already been generated for this schedule.`,
        );
      }

      const { semester } = schedule.section;
      if (!semester.semesterStartDate || !semester.semesterEndDate) {
        throw new BadRequestException(
          'Semester dates are not properly configured.',
        );
      }

      // 3. Map dayOfWeek string to JS Date getDay() index (0 = Sunday, 1 = Monday, etc.)
      const dayMap: Record<string, number> = {
        Sunday: 0,
        Monday: 1,
        Tuesday: 2,
        Wednesday: 3,
        Thursday: 4,
        Friday: 5,
        Saturday: 6,
      };

      const targetDay = dayMap[schedule.dayOfWeek];
      if (targetDay === undefined) {
        throw new BadRequestException(
          `Invalid dayOfWeek: ${schedule.dayOfWeek}`,
        );
      }

      // 4. Calculate all matching dates in range (bounded by schedule dates)
      const startDate = new Date(
        schedule.startDate || semester.semesterStartDate,
      );
      const endDate = new Date(schedule.endDate || semester.semesterEndDate);

      const sessionsToCreate: any[] = [];
      const currentDate = new Date(startDate);

      // Advance currentDate to the first matching day of week
      while (currentDate.getDay() !== targetDay) {
        currentDate.setDate(currentDate.getDate() + 1);
      }

      // Generate sessions until we pass the semester end date
      while (currentDate <= endDate) {
        sessionsToCreate.push({
          scheduleId: schedule.scheduleId,
          sessionDate: new Date(currentDate), // clone
          sessionStatus: 'scheduled' as any, // bypassing enum type check dynamically
          networkValidationEnabled: true,
          gpsValidationEnabled: true,
          faceValidationEnabled: true,
        });
        currentDate.setDate(currentDate.getDate() + 7);
      }

      if (sessionsToCreate.length === 0) {
        throw new BadRequestException(
          'No matching dates found in the semester range for this schedule.',
        );
      }

      // 5. Bulk insert
      const result = await tx.classSession.createMany({
        data: sessionsToCreate as any,
      });

      // 6. Audit log
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'CLASS_SESSION_GENERATE',
          status: 'success',
          payloadDetails: {
            scheduleId,
            sectionId: schedule.sectionId,
            generatedCount: result.count,
          },
        },
      });

      this.logger.log(
        `Actor ${actorId} generated ${result.count} sessions for schedule ${scheduleId}`,
      );

      return { generatedCount: result.count };
    });
  }

  // ── Private: mapper ────────────────────────────────────────────────────────

  private mapSchedule(s: any, roomCode: string): SectionScheduleResponseDto {
    return new SectionScheduleResponseDto({
      scheduleId: s.scheduleId,
      sectionId: s.sectionId,
      roomId: s.roomId,
      roomCode,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      startDate: s.startDate,
      endDate: s.endDate,
    });
  }
}
