import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateClassSectionDto } from './dto/create-class-section.dto';
import { UpdateClassSectionDto } from './dto/update-class-section.dto';
import { ClassSectionQueryDto } from './dto/class-section-query.dto';
import {
  ClassSectionDetailResponseDto,
  ClassSectionResponseDto,
  DeleteClassSectionResponseDto,
  PaginatedClassSectionResponseDto,
  PaginationMetaDto,
} from './dto/class-section-response.dto';
import { SessionListQueryDto } from './dto/session-list-query.dto';
import {
  ClassSessionItemDto,
  PaginatedClassSessionResponseDto,
  SessionPaginationMetaDto,
} from './dto/session-response.dto';
import { EnrolledStudentsQueryDto } from './dto/enrolled-students-query.dto';
import {
  BatchEnrollResultDto,
  EnrolledStudentItemDto,
  EnrolledStudentsPaginationMetaDto,
  PaginatedEnrolledStudentResponseDto,
  UnenrollResultDto,
} from './dto/enrolled-students-response.dto';
import { BatchEnrollStudentsDto } from './dto/enroll-students.dto';
import { resolveEffectiveSessionStatus } from '../common/utils/session-status.util';
import { validateTimeWindows } from '../attendance/utils/time-window.util';
import { ExcelStudentParserService } from './services/excel-student-parser.service';
import { PasswordService } from '../users/services/password.service';
import {
  ImportStudentDetailDto,
  ImportStudentsResponseDto,
} from './dto/import-students-excel.dto';

/**
 * ClassSectionsService — CRUD for class_section.
 *
 * Key invariants:
 *  - Lecturer role: GET list is auto-scoped to lecturerId = req.user.sub.
 *    Client-supplied lecturerId query param is ignored for lecturer role.
 *  - Student role: GET list is auto-scoped to sections with enrollment.studentId = req.user.sub.
 *  - No OwnershipGuard — all ownership checks live here in the service layer.
 *  - DELETE is blocked if enrollments or class_sessions exist (pre-check before FK cascade).
 *  - Updating lecturerId triggers overlap re-validation of all existing schedules for this section.
 */
@Injectable()
export class ClassSectionsService {
  private readonly logger = new Logger(ClassSectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly excelParser: ExcelStudentParserService,
    private readonly passwordService: PasswordService,
  ) {}

  // ── Create Section ─────────────────────────────────────────────────────────

  async createSection(
    dto: CreateClassSectionDto,
    adminId: string,
  ): Promise<ClassSectionResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Validate subject (must exist and be active)
      const subject = await tx.subject.findUnique({
        where: { subjectId: dto.subjectId },
      });
      if (!subject)
        throw new NotFoundException(`Subject ${dto.subjectId} not found.`);
      if (!subject.isActive) {
        throw new BadRequestException(
          `Subject "${subject.code}" is not active.`,
        );
      }

      // 2. Validate semester
      const semester = await tx.semester.findUnique({
        where: { semesterId: dto.semesterId },
      });
      if (!semester)
        throw new NotFoundException(`Semester ${dto.semesterId} not found.`);
      if (semester.semesterEndDate < new Date() && !semester.isActive) {
        throw new BadRequestException(
          `Cannot create class section for a past semester (${semester.semesterName}).`,
        );
      }

      // 3. Validate lecturer (must exist, be active, and have role 'lecturer')
      const lecturer = await tx.user.findUnique({
        where: { userId: dto.lecturerId },
        include: { role: { select: { roleName: true } } },
      });
      if (!lecturer)
        throw new NotFoundException(`User ${dto.lecturerId} not found.`);
      if (!lecturer.isActive) {
        throw new BadRequestException(
          `User "${lecturer.username}" is not active.`,
        );
      }
      if (lecturer.role.roleName !== 'lecturer') {
        throw new BadRequestException(
          `User "${lecturer.username}" does not have the "lecturer" role.`,
        );
      }

      // 4. Create section
      const section = await tx.classSection.create({
        data: {
          subjectId: dto.subjectId,
          semesterId: dto.semesterId,
          lecturerId: dto.lecturerId,
        },
        include: {
          subject: {
            select: { subjectId: true, code: true, name: true, credit: true },
          },
          semester: {
            select: {
              semesterId: true,
              semesterName: true,
              code: true,
              isActive: true,
            },
          },
          lecturer: { select: { userId: true, fullName: true, email: true } },
        },
      });

      // 5. Audit log
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'CLASS_SECTION_CREATE',
          status: 'success',
          payloadDetails: {
            sectionId: section.sectionId,
            subjectId: dto.subjectId,
            semesterId: dto.semesterId,
            lecturerId: dto.lecturerId,
          },
        },
      });

      this.logger.log(
        `Admin ${adminId} created class section ${section.sectionId}`,
      );
      return this.mapSection(section);
    });
  }

  // ── List Sections ──────────────────────────────────────────────────────────

  async listSections(
    query: ClassSectionQueryDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<PaginatedClassSectionResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    // Build where clause — role-based scope overrides client params
    const where: any = {};

    if (actorRole === 'lecturer') {
      // Force scope to own sections regardless of any query param
      where.lecturerId = actorId;
    } else if (actorRole === 'student') {
      // Force scope to enrolled sections
      where.enrollments = { some: { studentId: actorId } };
    } else {
      // Admin: respect optional client filters
      if (query.lecturerId) where.lecturerId = query.lecturerId;
      if (query.studentId)
        where.enrollments = { some: { studentId: query.studentId } };
    }

    // Shared optional filters (applied for all roles)
    if (query.semesterId) where.semesterId = query.semesterId;
    if (query.subjectId) where.subjectId = query.subjectId;
    if (query.search) {
      where.subject = {
        OR: [
          { code: { contains: query.search, mode: 'insensitive' } },
          { name: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    const [sections, total] = await this.prisma.$transaction([
      this.prisma.classSection.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          subject: {
            select: { subjectId: true, code: true, name: true, credit: true },
          },
          semester: {
            select: {
              semesterId: true,
              semesterName: true,
              code: true,
              isActive: true,
            },
          },
          lecturer: { select: { userId: true, fullName: true, email: true } },
          _count: {
            select: { enrollments: true },
          },
          sectionSchedules: {
            select: {
              startTime: true,
              endTime: true,
              room: { select: { room: true } },
              classSessions: {
                select: { sessionStatus: true, sessionDate: true },
              },
            },
          },
        },
      }),
      this.prisma.classSection.count({ where }),
    ]);

    const data = sections.map((s) => this.mapSection(s));
    const meta: PaginationMetaDto = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    return new PaginatedClassSectionResponseDto(data, meta);
  }

  // ── Get Section by ID ──────────────────────────────────────────────────────

  async getSectionById(
    sectionId: string,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<ClassSectionDetailResponseDto> {
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId },
      include: {
        subject: {
          select: { subjectId: true, code: true, name: true, credit: true },
        },
        semester: {
          select: {
            semesterId: true,
            semesterName: true,
            code: true,
            isActive: true,
          },
        },
        lecturer: { select: { userId: true, fullName: true, email: true } },
        sectionSchedules: {
          include: { room: { select: { room: true } } },
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
        enrollments: { select: { enrollmentId: true } },
      },
    });
    if (!section)
      throw new NotFoundException(`Class section ${sectionId} not found.`);

    // Ownership check
    if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
      throw new ForbiddenException(
        'You do not have access to this class section.',
      );
    }
    if (actorRole === 'student') {
      const enrolled = section.enrollments.some((e: any) => true); // We loaded all enrollments
      // Re-query scoped enrollment to check
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { sectionId, studentId: actorId },
      });
      if (!enrollment) {
        throw new ForbiddenException(
          'You are not enrolled in this class section.',
        );
      }
    }

    const schedules = section.sectionSchedules.map((ss: any) => ({
      scheduleId: ss.scheduleId,
      roomId: ss.roomId,
      roomCode: ss.room.room,
      dayOfWeek: ss.dayOfWeek,
      startTime: ss.startTime,
      endTime: ss.endTime,
      startDate: ss.startDate,
      endDate: ss.endDate,
    }));

    return new ClassSectionDetailResponseDto({
      sectionId: section.sectionId,
      subject: section.subject,
      semester: section.semester,
      lecturer: section.lecturer,
      createdAt: section.createdAt,
      updatedAt: section.updatedAt,
      schedules,
      enrollmentCount: section.enrollments.length,
      earlyBufferMinutes: section.earlyBufferMinutes,
      gracePeriodMinutes: section.gracePeriodMinutes,
      maxLateMinutes: section.maxLateMinutes,
    });
  }

  // ── Update Section ─────────────────────────────────────────────────────────

  async updateSection(
    sectionId: string,
    dto: UpdateClassSectionDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<ClassSectionResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.classSection.findUnique({
        where: { sectionId },
        include: {
          semester: true,
          sectionSchedules: { select: { scheduleId: true } },
        },
      });
      if (!existing)
        throw new NotFoundException(`Class section ${sectionId} not found.`);

      // Ownership check
      if (actorRole === 'lecturer') {
        if (existing.lecturerId !== actorId) {
          throw new ForbiddenException(
            'You do not have permission to update this section.',
          );
        }
        // Lecturer may not change lecturerId
        if (dto.lecturerId !== undefined) {
          throw new ForbiddenException(
            'Lecturer role cannot change the assigned lecturer.',
          );
        }
      }

      validateTimeWindows(dto);

      const effectiveGrace =
        dto.gracePeriodMinutes !== undefined
          ? dto.gracePeriodMinutes
          : existing.gracePeriodMinutes;
      const effectiveMaxLate =
        dto.maxLateMinutes !== undefined
          ? dto.maxLateMinutes
          : existing.maxLateMinutes;

      if (
        effectiveGrace !== null &&
        effectiveGrace !== undefined &&
        effectiveMaxLate !== null &&
        effectiveMaxLate !== undefined &&
        effectiveGrace > effectiveMaxLate
      ) {
        throw new BadRequestException(
          'gracePeriodMinutes cannot be greater than maxLateMinutes',
        );
      }

      // Validate new subject if provided
      if (dto.subjectId !== undefined) {
        const subject = await tx.subject.findUnique({
          where: { subjectId: dto.subjectId },
        });
        if (!subject)
          throw new NotFoundException(`Subject ${dto.subjectId} not found.`);
        if (!subject.isActive) {
          throw new BadRequestException(
            `Subject "${subject.code}" is not active.`,
          );
        }
      }

      // Validate new semester if provided
      if (dto.semesterId !== undefined) {
        const semester = await tx.semester.findUnique({
          where: { semesterId: dto.semesterId },
        });
        if (!semester)
          throw new NotFoundException(`Semester ${dto.semesterId} not found.`);
      }

      // Validate new lecturer if provided (Admin only path)
      if (dto.lecturerId !== undefined) {
        const newLecturer = await tx.user.findUnique({
          where: { userId: dto.lecturerId },
          include: { role: { select: { roleName: true } } },
        });
        if (!newLecturer)
          throw new NotFoundException(`User ${dto.lecturerId} not found.`);
        if (!newLecturer.isActive) {
          throw new BadRequestException(
            `User "${newLecturer.username}" is not active.`,
          );
        }
        if (newLecturer.role.roleName !== 'lecturer') {
          throw new BadRequestException(
            `User "${newLecturer.username}" does not have the "lecturer" role.`,
          );
        }

        // Re-validate ALL existing schedules against new lecturer's timetable
        if (existing.sectionSchedules.length > 0) {
          const existingSchedules = await tx.sectionSchedule.findMany({
            where: { sectionId },
          });
          for (const sched of existingSchedules) {
            const conflicts = await tx.sectionSchedule.findMany({
              where: {
                dayOfWeek: sched.dayOfWeek,
                startDate: { lte: sched.endDate },
                endDate: { gte: sched.startDate },
                startTime: { lt: sched.endTime },
                endTime: { gt: sched.startTime },
                NOT: { sectionId }, // exclude all schedules of this section
                section: { lecturerId: dto.lecturerId },
              },
              include: {
                section: {
                  include: {
                    subject: { select: { code: true } },
                    lecturer: { select: { fullName: true } },
                  },
                },
              },
            });
            if (conflicts.length > 0) {
              throw new ConflictException(
                `Changing lecturer would create schedule conflicts on ${sched.dayOfWeek}. ` +
                  `Resolve existing schedule conflicts before reassigning this section.`,
              );
            }
          }
        }
      }

      // Update section
      const updated = await tx.classSection.update({
        where: { sectionId },
        data: {
          ...(dto.subjectId !== undefined && { subjectId: dto.subjectId }),
          ...(dto.semesterId !== undefined && { semesterId: dto.semesterId }),
          ...(dto.lecturerId !== undefined && { lecturerId: dto.lecturerId }),
          ...(dto.earlyBufferMinutes !== undefined && {
            earlyBufferMinutes: dto.earlyBufferMinutes,
          }),
          ...(dto.gracePeriodMinutes !== undefined && {
            gracePeriodMinutes: dto.gracePeriodMinutes,
          }),
          ...(dto.maxLateMinutes !== undefined && {
            maxLateMinutes: dto.maxLateMinutes,
          }),
          updatedAt: new Date(),
        },
        include: {
          subject: {
            select: { subjectId: true, code: true, name: true, credit: true },
          },
          semester: {
            select: {
              semesterId: true,
              semesterName: true,
              code: true,
              isActive: true,
            },
          },
          lecturer: { select: { userId: true, fullName: true, email: true } },
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'CLASS_SECTION_UPDATE',
          status: 'success',
          payloadDetails: {
            sectionId,
            updatedFields: Object.keys(dto).filter(
              (k) => (dto as any)[k] !== undefined,
            ),
          },
        },
      });

      this.logger.log(`Actor ${actorId} updated class section ${sectionId}`);
      return this.mapSection(updated);
    });
  }

  // ── Delete Section ─────────────────────────────────────────────────────────

  async deleteSection(
    sectionId: string,
    adminId: string,
  ): Promise<DeleteClassSectionResponseDto> {
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId },
    });
    if (!section)
      throw new NotFoundException(`Class section ${sectionId} not found.`);

    // Pre-check: enrollments (would CASCADE but we guard explicitly for clarity)
    const enrollmentCount = await this.prisma.enrollment.count({
      where: { sectionId },
    });
    if (enrollmentCount > 0) {
      throw new ConflictException(
        `Cannot delete class section — ${enrollmentCount} student(s) are enrolled. ` +
          `Unenroll all students first.`,
      );
    }

    // Pre-check: attendance records (block if actual attendance check-in records exist)
    const attendanceRecordCount = await this.prisma.attendance.count({
      where: { session: { schedule: { sectionId } } },
    });
    if (attendanceRecordCount > 0) {
      throw new ConflictException(
        `Cannot delete class section — ${attendanceRecordCount} finalized attendance record(s) exist.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.classSection.delete({ where: { sectionId } });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'CLASS_SECTION_DELETE',
          status: 'success',
          payloadDetails: {
            deletedSectionId: sectionId,
            subjectId: section.subjectId,
            semesterId: section.semesterId,
          },
        },
      });
    });

    this.logger.log(`Admin ${adminId} deleted class section ${sectionId}`);
    return {
      message: 'Class section permanently deleted.',
      deletedSectionId: sectionId,
    };
  }

  // ── Get Section Sessions (with Attendance Summary) ────────────────────────

  async getSectionSessions(
    sectionId: string,
    query: SessionListQueryDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<PaginatedClassSessionResponseDto> {
    // 1. Verify section exists and enforce ownership
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId },
      select: { sectionId: true, lecturerId: true },
    });
    if (!section)
      throw new NotFoundException(`Class section ${sectionId} not found.`);
    if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
      throw new ForbiddenException(
        'You do not have access to this class section.',
      );
    }
    if (actorRole === 'student') {
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { sectionId, studentId: actorId },
      });
      if (!enrollment)
        throw new ForbiddenException(
          'You are not enrolled in this class section.',
        );
    }

    // 2. Build date filter
    const dateFilter: Record<string, Date> = {};
    if (query.startDate) dateFilter.gte = new Date(query.startDate);
    if (query.endDate) dateFilter.lte = new Date(query.endDate);

    const where: any = { schedule: { sectionId } };
    if (query.status) where.sessionStatus = query.status;
    if (Object.keys(dateFilter).length > 0) where.sessionDate = dateFilter;

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    // 3. Fetch sessions (paginated) with schedule + room
    const [sessions, total] = await this.prisma.$transaction([
      this.prisma.classSession.findMany({
        where,
        skip,
        take: limit,
        orderBy: { sessionDate: 'asc' },
        select: {
          sessionId: true,
          sessionDate: true,
          sessionStatus: true,
          networkValidationEnabled: true,
          gpsValidationEnabled: true,
          faceValidationEnabled: true,
          schedule: {
            select: {
              dayOfWeek: true,
              startTime: true,
              endTime: true,
              room: { select: { room: true } },
            },
          },
        },
      }),
      this.prisma.classSession.count({ where }),
    ]);

    if (sessions.length === 0) {
      const meta: SessionPaginationMetaDto = {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
      return new PaginatedClassSessionResponseDto([], meta);
    }

    // 4. Attendance summary via groupBy
    const sessionIds = sessions.map((s) => s.sessionId);
    const [statusGroups, totalStudents] = await Promise.all([
      this.prisma.attendance.groupBy({
        by: ['sessionId', 'status'],
        where: { sessionId: { in: sessionIds } },
        _count: { attendanceId: true },
      }),
      this.prisma.enrollment.count({ where: { sectionId } }),
    ]);

    // 5. Build per-session status map: sessionId -> status -> count
    const summaryMap = new Map<string, Map<string, number>>();
    for (const group of statusGroups) {
      if (!summaryMap.has(group.sessionId))
        summaryMap.set(group.sessionId, new Map());
      summaryMap
        .get(group.sessionId)!
        .set(group.status, group._count.attendanceId);
    }

    // 6. Format time helper (HH:mm from full DateTime)
    const fmtTime = (dt: Date | null | undefined): string =>
      dt ? dt.toISOString().slice(11, 16) : '--:--';
    const fmtDate = (dt: Date): string => dt.toISOString().slice(0, 10);

    const data: ClassSessionItemDto[] = sessions.map((s) => {
      const statusMap =
        summaryMap.get(s.sessionId) ?? new Map<string, number>();
      const presentCount = statusMap.get('present') ?? 0;
      const lateCount = statusMap.get('late') ?? 0;
      const absentCount = statusMap.get('absent') ?? 0;
      const excusedCount = statusMap.get('excused') ?? 0;
      const evaluated = presentCount + lateCount + absentCount + excusedCount;
      const pendingCount = Math.max(0, totalStudents - evaluated);
      const attendanceRate =
        totalStudents > 0
          ? Math.round(((presentCount + lateCount) / totalStudents) * 100)
          : 0;

      const effectiveStatus = resolveEffectiveSessionStatus(
        s.sessionStatus,
        s.sessionDate,
        s.schedule.startTime,
        s.schedule.endTime,
      );

      return {
        sessionId: s.sessionId,
        date: fmtDate(s.sessionDate),
        dayOfWeek: s.schedule.dayOfWeek,
        startTime: fmtTime(s.schedule.startTime),
        endTime: fmtTime(s.schedule.endTime),
        room: s.schedule.room.room,
        sessionStatus: effectiveStatus,
        validations: {
          networkEnabled: s.networkValidationEnabled ?? true,
          gpsEnabled: s.gpsValidationEnabled ?? true,
          faceEnabled: s.faceValidationEnabled ?? true,
        },
        summary: {
          totalStudents,
          presentCount,
          lateCount,
          absentCount,
          excusedCount,
          pendingCount,
          attendanceRate,
        },
      };
    });

    const meta: SessionPaginationMetaDto = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    return new PaginatedClassSessionResponseDto(data, meta);
  }

  // ── Get Enrolled Students (with Attendance Stats) ──────────────────────────

  async getSectionStudents(
    sectionId: string,
    query: EnrolledStudentsQueryDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<PaginatedEnrolledStudentResponseDto> {
    // 1. Verify section + ownership (admin/lecturer only per API design)
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId },
      select: { lecturerId: true },
    });
    if (!section)
      throw new NotFoundException(`Class section ${sectionId} not found.`);
    if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
      throw new ForbiddenException(
        'You do not have access to this class section.',
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    // 2. Build enrollment where clause with optional search
    const enrollmentWhere: any = { sectionId };
    if (query.search) {
      enrollmentWhere.student = {
        OR: [
          { fullName: { contains: query.search, mode: 'insensitive' } },
          { username: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    // 3. Fetch enrollments (paginated)
    const [enrollments, total] = await this.prisma.$transaction([
      this.prisma.enrollment.findMany({
        where: enrollmentWhere,
        skip,
        take: limit,
        orderBy: { student: { fullName: 'asc' } },
        select: {
          enrollmentId: true,
          createdAt: true,
          student: {
            select: {
              userId: true,
              username: true,
              fullName: true,
              email: true,
              avatarUrl: true,
              isActive: true,
              studentProfile: { select: { registeredAt: true } },
            },
          },
        },
      }),
      this.prisma.enrollment.count({ where: enrollmentWhere }),
    ]);

    if (enrollments.length === 0) {
      const meta: EnrolledStudentsPaginationMetaDto = {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
      return new PaginatedEnrolledStudentResponseDto([], meta);
    }

    // 4. Get total sessions for the section
    const totalSessions = await this.prisma.classSession.count({
      where: { schedule: { sectionId } },
    });

    // 5. Attendance stats per enrollment via groupBy
    const enrollmentIds = enrollments.map((e) => e.enrollmentId);
    const statusGroups = await this.prisma.attendance.groupBy({
      by: ['enrollmentId', 'status'],
      where: { enrollmentId: { in: enrollmentIds } },
      _count: { attendanceId: true },
    });

    // Build map: enrollmentId -> status -> count
    const statsMap = new Map<string, Map<string, number>>();
    for (const group of statusGroups) {
      if (!statsMap.has(group.enrollmentId))
        statsMap.set(group.enrollmentId, new Map());
      statsMap
        .get(group.enrollmentId)!
        .set(group.status, group._count.attendanceId);
    }

    const data: EnrolledStudentItemDto[] = enrollments.map((e) => {
      const sm = statsMap.get(e.enrollmentId) ?? new Map<string, number>();
      const presentCount = sm.get('present') ?? 0;
      const lateCount = sm.get('late') ?? 0;
      const absentCount = sm.get('absent') ?? 0;
      const excusedCount = sm.get('excused') ?? 0;
      const attendanceRate =
        totalSessions > 0
          ? Math.round(
              ((presentCount + lateCount) / totalSessions) * 100 * 10,
            ) / 10
          : 0;

      return {
        enrollmentId: e.enrollmentId,
        studentId: e.student.userId,
        mssv: e.student.username,
        name: e.student.fullName,
        email: e.student.email,
        avatarUrl: e.student.avatarUrl ?? null,
        faceRegistered: e.student.studentProfile?.registeredAt != null,
        isActive: e.student.isActive,
        enrolledAt: e.createdAt?.toISOString() ?? new Date(0).toISOString(),
        attendanceStats: {
          totalSessions,
          presentCount,
          lateCount,
          absentCount,
          excusedCount,
          attendanceRate,
        },
      };
    });

    const meta: EnrolledStudentsPaginationMetaDto = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    return new PaginatedEnrolledStudentResponseDto(data, meta);
  }

  // ── Enroll Students (Batch) ────────────────────────────────────────────────

  async enrollStudents(
    sectionId: string,
    dto: BatchEnrollStudentsDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<BatchEnrollResultDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Verify section + ownership
      const section = await tx.classSection.findUnique({
        where: { sectionId },
        select: { lecturerId: true },
      });
      if (!section)
        throw new NotFoundException(`Class section ${sectionId} not found.`);
      if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
        throw new ForbiddenException(
          'You do not have access to this class section.',
        );
      }

      // 2. Validate each student: must exist, be active, and have role 'student'
      const users = await tx.user.findMany({
        where: { userId: { in: dto.studentIds } },
        include: { role: { select: { roleName: true } } },
      });
      const foundIds = new Set(users.map((u) => u.userId));
      const missingIds = dto.studentIds.filter((id) => !foundIds.has(id));
      if (missingIds.length > 0) {
        throw new NotFoundException(
          `User(s) not found: ${missingIds.join(', ')}`,
        );
      }
      const invalidUsers = users.filter(
        (u) => !u.isActive || u.role.roleName !== 'student',
      );
      if (invalidUsers.length > 0) {
        const names = invalidUsers.map((u) => u.username).join(', ');
        throw new BadRequestException(
          `User(s) are not active students: ${names}`,
        );
      }

      // 3. Find already-enrolled students to skip
      const existingEnrollments = await tx.enrollment.findMany({
        where: { sectionId, studentId: { in: dto.studentIds } },
        select: { studentId: true },
      });
      const alreadyEnrolled = new Set(
        existingEnrollments.map((e) => e.studentId),
      );
      const toEnroll = dto.studentIds.filter((id) => !alreadyEnrolled.has(id));

      // 4. Create enrollment rows
      if (toEnroll.length > 0) {
        await tx.enrollment.createMany({
          data: toEnroll.map((studentId) => ({ studentId, sectionId })),
          skipDuplicates: true,
        });
      }

      // 5. Audit log
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'ENROLLMENT_BATCH_ADD',
          status: 'success',
          payloadDetails: {
            sectionId,
            enrolledCount: toEnroll.length,
            skippedCount: alreadyEnrolled.size,
            enrolledStudentIds: toEnroll,
          },
        },
      });

      this.logger.log(
        `Actor ${actorId} enrolled ${toEnroll.length} students in section ${sectionId}`,
      );
      return { enrolled: toEnroll.length, skipped: [...alreadyEnrolled] };
    });
  }

  // ── Unenroll Student ───────────────────────────────────────────────────────

  async unenrollStudent(
    sectionId: string,
    studentId: string,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<UnenrollResultDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Verify section + ownership
      const section = await tx.classSection.findUnique({
        where: { sectionId },
        select: { lecturerId: true },
      });
      if (!section)
        throw new NotFoundException(`Class section ${sectionId} not found.`);
      if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
        throw new ForbiddenException(
          'You do not have access to this class section.',
        );
      }

      // 2. Verify enrollment exists
      const enrollment = await tx.enrollment.findFirst({
        where: { sectionId, studentId },
        select: { enrollmentId: true },
      });
      if (!enrollment) {
        throw new NotFoundException(
          `Student ${studentId} is not enrolled in section ${sectionId}.`,
        );
      }

      // 3. Check for active attendance history (soft restriction)
      const activeAttendanceCount = await tx.attendance.count({
        where: {
          enrollmentId: enrollment.enrollmentId,
          status: { in: ['present', 'late', 'absent', 'excused'] },
        },
      });
      if (activeAttendanceCount > 0) {
        throw new ConflictException(
          `Cannot unenroll student — they have ${activeAttendanceCount} finalized attendance record(s). ` +
            'Archive or manual override required before unenrolling.',
        );
      }

      // 4. Delete pending attendance records then enrollment
      await tx.attendance.deleteMany({
        where: { enrollmentId: enrollment.enrollmentId },
      });
      await tx.enrollment.delete({
        where: { enrollmentId: enrollment.enrollmentId },
      });

      // 5. Audit log
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'ENROLLMENT_REMOVE',
          status: 'success',
          payloadDetails: {
            sectionId,
            studentId,
            deletedEnrollmentId: enrollment.enrollmentId,
          },
        },
      });

      this.logger.log(
        `Actor ${actorId} unenrolled student ${studentId} from section ${sectionId}`,
      );
      return {
        message: 'Student unenrolled successfully.',
        deletedEnrollmentId: enrollment.enrollmentId,
      };
    });
  }

  // ── Private: mapper ────────────────────────────────────────────────────────

  private mapSection(s: any): ClassSectionResponseDto {
    let totalSessions: number | undefined = undefined;
    let completedSessions: number | undefined = undefined;
    let roomCode: string | null = null;

    if (s.sectionSchedules) {
      totalSessions = 0;
      completedSessions = 0;
      for (const sch of s.sectionSchedules) {
        if (!roomCode && sch.room?.room) {
          roomCode = sch.room.room;
        }
        if (sch.classSessions) {
          totalSessions += sch.classSessions.length;
          completedSessions += sch.classSessions.filter((sess: any) => {
            const st = resolveEffectiveSessionStatus(
              sess.sessionStatus,
              sess.sessionDate,
              sch.startTime,
              sch.endTime,
            );
            return st === 'completed' || st === 'ongoing';
          }).length;
        }
      }
    }

    const enrollmentCount =
      typeof s._count?.enrollments === 'number'
        ? s._count.enrollments
        : typeof s.enrollmentCount === 'number'
          ? s.enrollmentCount
          : undefined;

    return new ClassSectionResponseDto({
      sectionId: s.sectionId,
      subject: {
        subjectId: s.subject.subjectId,
        code: s.subject.code,
        name: s.subject.name,
        credit: s.subject.credit,
      },
      semester: {
        semesterId: s.semester.semesterId,
        semesterName: s.semester.semesterName,
        code: s.semester.code ?? null,
        isActive: s.semester.isActive,
      },
      lecturer: {
        userId: s.lecturer.userId,
        fullName: s.lecturer.fullName,
        email: s.lecturer.email,
      },
      createdAt: s.createdAt ?? null,
      updatedAt: s.updatedAt ?? null,
      totalSessions,
      completedSessions,
      enrollmentCount,
      roomCode,
      earlyBufferMinutes: s.earlyBufferMinutes,
      gracePeriodMinutes: s.gracePeriodMinutes,
      maxLateMinutes: s.maxLateMinutes,
    });
  }

  // ── Get Import Template ───────────────────────────────────────────────────

  async getImportTemplate(): Promise<Buffer> {
    return this.excelParser.generateSampleTemplate();
  }

  // ── Import Students From Excel / CSV ──────────────────────────────────────

  async importStudentsFromExcel(
    sectionId: string,
    fileBuffer: Buffer,
    originalName: string,
    dryRun: boolean,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<ImportStudentsResponseDto> {
    // 1. Verify section exists and ownership
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId },
      select: { sectionId: true, lecturerId: true },
    });
    if (!section) {
      throw new NotFoundException(`Class section ${sectionId} not found.`);
    }
    if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
      throw new ForbiddenException(
        'You do not have access to this class section.',
      );
    }

    // 2. Parse file buffer using ExcelStudentParserService
    const parseResult = await this.excelParser.parseStudentFile(fileBuffer);

    // 3. Resolve student role in database
    const studentRole = await this.prisma.role.findUnique({
      where: { roleName: 'student' },
    });
    if (!studentRole) {
      throw new NotFoundException("Role 'student' not found in database.");
    }

    // 4. Batch query existing users by username and email
    const allMssv = parseResult.validStudents.map((s) => s.mssv);
    const allEmails = parseResult.validStudents.map((s) => s.email);

    const existingUsers =
      allMssv.length > 0 || allEmails.length > 0
        ? await this.prisma.user.findMany({
            where: {
              OR: [{ username: { in: allMssv } }, { email: { in: allEmails } }],
            },
            include: { role: { select: { roleName: true } } },
          })
        : [];

    const userByUsername = new Map<string, any>(
      existingUsers.map((u) => [u.username, u]),
    );
    const userByEmail = new Map<string, any>(
      existingUsers.map((u) => [u.email.toLowerCase(), u]),
    );

    // 5. Batch query existing enrollments in this section
    const existingUserIds = existingUsers.map((u) => u.userId);
    const existingEnrollments =
      existingUserIds.length > 0
        ? await this.prisma.enrollment.findMany({
            where: {
              sectionId,
              studentId: { in: existingUserIds },
            },
            select: { studentId: true },
          })
        : [];
    const enrolledUserIds = new Set(
      existingEnrollments.map((e) => e.studentId),
    );

    // 6. Classification stage according to matching matrix
    const details: ImportStudentDetailDto[] = [];
    const candidatesToCreate: Array<{
      student: any;
      detail: ImportStudentDetailDto;
    }> = [];
    const candidatesToEnroll: Array<{
      user: any;
      detail: ImportStudentDetailDto;
    }> = [];

    // Push invalid rows from parser first (format errors, missing fields, internal file dupes)
    for (const inv of parseResult.invalidRows) {
      details.push({
        rowNumber: inv.rowNumber,
        mssv: inv.mssv,
        fullName: inv.fullName,
        email: inv.email,
        status: 'failed',
        reason: inv.validationError || 'Dữ liệu không hợp lệ',
      });
    }

    // Classify valid student rows
    for (const s of parseResult.validStudents) {
      const uByMssv = userByUsername.get(s.mssv);
      const uByEmail = userByEmail.get(s.email);

      // Case 4: Cross-conflict (MSSV matches User A, but Email matches User B)
      if (uByMssv && uByEmail && uByMssv.userId !== uByEmail.userId) {
        details.push({
          rowNumber: s.rowNumber,
          mssv: s.mssv,
          fullName: s.fullName,
          email: s.email,
          status: 'failed',
          reason: `Xung đột dữ liệu: Mã SV thuộc tài khoản '${uByMssv.username}' nhưng Email thuộc tài khoản '${uByEmail.username}' trong hệ thống.`,
        });
        continue;
      }

      // Case 5: Email-only mismatch (MSSV not found, but Email belongs to User B with different username)
      if (!uByMssv && uByEmail) {
        details.push({
          rowNumber: s.rowNumber,
          mssv: s.mssv,
          fullName: s.fullName,
          email: s.email,
          status: 'failed',
          reason: `Email đã thuộc về tài khoản khác trong hệ thống (username '${uByEmail.username}' khác Mã SV '${s.mssv}').`,
        });
        continue;
      }

      // Existing User found by MSSV
      if (uByMssv) {
        // Case 6: Role mismatch
        if (uByMssv.role.roleName !== 'student') {
          details.push({
            rowNumber: s.rowNumber,
            mssv: s.mssv,
            fullName: s.fullName,
            email: s.email,
            status: 'failed',
            reason: `Tài khoản đã tồn tại trong hệ thống với vai trò '${uByMssv.role.roleName}', không thể thêm vào lớp sinh viên.`,
          });
          continue;
        }

        // Case 7: Inactive user
        if (!uByMssv.isActive) {
          details.push({
            rowNumber: s.rowNumber,
            mssv: s.mssv,
            fullName: s.fullName,
            email: s.email,
            status: 'failed',
            reason:
              'Tài khoản sinh viên đang bị vô hiệu hóa hoặc bị khóa. Vui lòng liên hệ quản trị viên.',
          });
          continue;
        }

        // Case 2: Already enrolled in section
        if (enrolledUserIds.has(uByMssv.userId)) {
          details.push({
            rowNumber: s.rowNumber,
            mssv: s.mssv,
            fullName: s.fullName,
            email: s.email,
            status: 'skipped',
            reason: 'Sinh viên đã có trong lớp học phần này.',
          });
          continue;
        }

        // Case 3: Existing user, newly enroll
        const detailItem: ImportStudentDetailDto = {
          rowNumber: s.rowNumber,
          mssv: s.mssv,
          fullName: s.fullName,
          email: s.email,
          status: 'enrolled',
          reason: 'Tài khoản sinh viên đã tồn tại, đã ghi danh vào lớp.',
        };
        details.push(detailItem);
        candidatesToEnroll.push({ user: uByMssv, detail: detailItem });
        continue;
      }

      // Case 1: New user (neither MSSV nor Email found)
      const detailItem: ImportStudentDetailDto = {
        rowNumber: s.rowNumber,
        mssv: s.mssv,
        fullName: s.fullName,
        email: s.email,
        status: 'created',
      };
      details.push(detailItem);
      candidatesToCreate.push({ student: s, detail: detailItem });
    }

    // Sort details back by rowNumber for consistent output
    details.sort((a, b) => a.rowNumber - b.rowNumber);

    // 7. Check if dry-run
    if (dryRun) {
      const summary = this.buildSummary(details);
      return {
        success: true,
        isDryRun: true,
        sectionId,
        summary,
        details,
      };
    }

    // 8. Execution Stage: Commit to database
    // Hash default password '12345678' only if there are new accounts to create
    const defaultPasswordHash =
      candidatesToCreate.length > 0
        ? await this.passwordService.hashPassword('12345678')
        : '';

    // Process creations in concurrent chunks of 5
    const CHUNK_SIZE = 5;
    for (let i = 0; i < candidatesToCreate.length; i += CHUNK_SIZE) {
      const chunk = candidatesToCreate.slice(i, i + CHUNK_SIZE);
      await Promise.all(
        chunk.map(async ({ student, detail }) => {
          try {
            await this.prisma.$transaction(async (tx) => {
              const newUser = await tx.user.create({
                data: {
                  username: student.mssv,
                  email: student.email,
                  fullName: student.fullName,
                  password: defaultPasswordHash,
                  roleId: studentRole.roleId,
                  mustChangePassword: true,
                  createdBy: actorId,
                  updatedBy: actorId,
                },
              });

              await tx.studentProfile.create({
                data: { studentId: newUser.userId },
              });

              await tx.enrollment.create({
                data: { studentId: newUser.userId, sectionId },
              });
            });
          } catch (err: any) {
            if (err?.code === 'P2002') {
              // Concurrency race: user created in another request; fallback
              await this.handleP2002Fallback(student, sectionId, detail);
            } else {
              detail.status = 'failed';
              detail.reason = err?.message || 'Lỗi khi tạo tài khoản sinh viên';
            }
          }
        }),
      );
    }

    // Process enrollments for existing users in chunks of 5
    for (let i = 0; i < candidatesToEnroll.length; i += CHUNK_SIZE) {
      const chunk = candidatesToEnroll.slice(i, i + CHUNK_SIZE);
      await Promise.all(
        chunk.map(async ({ user, detail }) => {
          try {
            await this.prisma.$transaction(async (tx) => {
              // Ensure student profile exists
              await tx.studentProfile.upsert({
                where: { studentId: user.userId },
                create: { studentId: user.userId },
                update: {},
              });

              await tx.enrollment.create({
                data: { studentId: user.userId, sectionId },
              });
            });
          } catch (err: any) {
            if (err?.code === 'P2002') {
              detail.status = 'skipped';
              detail.reason = 'Sinh viên đã có trong lớp học phần này.';
            } else {
              detail.status = 'failed';
              detail.reason = err?.message || 'Lỗi khi ghi danh sinh viên';
            }
          }
        }),
      );
    }

    const finalSummary = this.buildSummary(details);

    // 9. Write Audit Log (isolated try/catch so audit failure doesn't crash response)
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId,
          actionType: 'STUDENT_IMPORT_EXCEL',
          status: 'success',
          payloadDetails: {
            sectionId,
            fileName: originalName,
            fileSizeBytes: fileBuffer.length,
            isDryRun: false,
            summary: finalSummary,
          },
        },
      });
    } catch (auditErr: any) {
      this.logger.warn(
        `Failed to write audit log for student import: ${auditErr.message}`,
      );
    }

    this.logger.log(
      `Actor ${actorId} imported ${finalSummary.total} students into section ${sectionId} (created: ${finalSummary.created}, enrolled: ${finalSummary.enrolled}, skipped: ${finalSummary.skipped}, failed: ${finalSummary.failed})`,
    );

    return {
      success: true,
      isDryRun: false,
      sectionId,
      summary: finalSummary,
      details,
    };
  }

  // ── Private helpers for import ─────────────────────────────────────────────

  private buildSummary(details: ImportStudentDetailDto[]) {
    const created = details.filter((d) => d.status === 'created').length;
    const enrolled = details.filter((d) => d.status === 'enrolled').length;
    const skipped = details.filter((d) => d.status === 'skipped').length;
    const failed = details.filter((d) => d.status === 'failed').length;
    return {
      total: details.length,
      created,
      enrolled,
      skipped,
      failed,
      defaultPassword: '12345678',
    };
  }

  private async handleP2002Fallback(
    student: any,
    sectionId: string,
    detail: ImportStudentDetailDto,
  ): Promise<void> {
    try {
      // Re-fetch user created concurrently
      const user = await this.prisma.user.findFirst({
        where: {
          OR: [{ username: student.mssv }, { email: student.email }],
        },
        include: { role: true },
      });

      if (!user) {
        detail.status = 'failed';
        detail.reason = 'Xung đột dữ liệu đồng thời khi tạo người dùng.';
        return;
      }

      if (user.role.roleName !== 'student') {
        detail.status = 'failed';
        detail.reason = `Tài khoản đã tồn tại với vai trò '${user.role.roleName}', không thể thêm vào lớp sinh viên.`;
        return;
      }

      if (!user.isActive) {
        detail.status = 'failed';
        detail.reason = 'Tài khoản sinh viên đang bị vô hiệu hóa hoặc bị khóa.';
        return;
      }

      // Check existing enrollment
      const existing = await this.prisma.enrollment.findUnique({
        where: {
          studentId_sectionId: { studentId: user.userId, sectionId },
        },
      });

      if (existing) {
        detail.status = 'skipped';
        detail.reason = 'Sinh viên đã có trong lớp học phần này.';
        return;
      }

      // Ensure profile and create enrollment
      await this.prisma.$transaction(async (tx) => {
        await tx.studentProfile.upsert({
          where: { studentId: user.userId },
          create: { studentId: user.userId },
          update: {},
        });
        await tx.enrollment.create({
          data: { studentId: user.userId, sectionId },
        });
      });

      detail.status = 'enrolled';
      detail.reason = 'Tài khoản sinh viên đã tồn tại, đã ghi danh vào lớp.';
    } catch (err: any) {
      if (err?.code === 'P2002') {
        detail.status = 'skipped';
        detail.reason = 'Sinh viên đã có trong lớp học phần này.';
      } else {
        detail.status = 'failed';
        detail.reason = err?.message || 'Lỗi khi xử lý ghi danh sinh viên';
      }
    }
  }
}
