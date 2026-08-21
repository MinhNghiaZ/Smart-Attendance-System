import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  ActiveClassItemDto,
  AdminStatsResponseDto,
  AtRiskCourseDto,
  LecturerStatsResponseDto,
  LecturerTodaySessionDto,
  StudentStatsResponseDto,
} from './dto/dashboard-response.dto';
import { resolveEffectiveSessionStatus } from '../common/utils/session-status.util';

/**
 * DashboardService — read-only aggregate statistics for all three dashboards.
 *
 * All queries are intentionally non-transactional (parallel Promise.all) because
 * dashboard data is best-effort / near-realtime — perfect consistency at the
 * cost of a distributed lock is not worth it here.
 */
@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Time helpers ────────────────────────────────────────────────────────────

  private fmtTime(dt: Date | null | undefined): string {
    return dt ? dt.toISOString().slice(11, 16) : '--:--';
  }

  /** Returns today at midnight (UTC) and start of tomorrow for date range queries (UTC+7 Vietnam) */
  private todayRange(): { start: Date; end: Date } {
    const now = new Date();
    const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
    const vnDate = new Date(vnMs);
    const y = vnDate.getUTCFullYear();
    const m = vnDate.getUTCMonth();
    const d = vnDate.getUTCDate();

    const start = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m, d + 1, 0, 0, 0, 0));
    return { start, end };
  }

  // ── Admin Stats ─────────────────────────────────────────────────────────────

  async getAdminStats(): Promise<AdminStatsResponseDto> {
    const { start: todayStart, end: todayEnd } = this.todayRange();

    // Find the active semester
    const activeSemester = await this.prisma.semester.findFirst({
      where: { isActive: true },
      select: { semesterId: true },
    });

    const [totalClasses, totalStudents, attendanceCounts, activeClassesNow] =
      await Promise.all([
        // Class sections in the active semester (or total if none active)
        this.prisma.classSection.count({
          where: activeSemester
            ? { semesterId: activeSemester.semesterId }
            : {},
        }),
        // Total active students
        this.prisma.user.count({
          where: { isActive: true, role: { roleName: 'student' } },
        }),
        // Attendance aggregates for overall rate
        this.prisma.attendance.groupBy({
          by: ['status'],
          _count: { attendanceId: true },
          where: activeSemester
            ? {
                session: {
                  schedule: {
                    section: { semesterId: activeSemester.semesterId },
                  },
                },
              }
            : {},
        }),
        // Sessions currently ongoing today
        this.prisma.classSession.count({
          where: {
            sessionStatus: 'ongoing',
            sessionDate: { gte: todayStart, lt: todayEnd },
          },
        }),
      ]);

    // Compute overall attendance rate
    let present = 0,
      totalEvaluated = 0;
    for (const g of attendanceCounts) {
      if (g.status === 'present' || g.status === 'late')
        present += g._count.attendanceId;
      if (g.status !== 'pending') totalEvaluated += g._count.attendanceId;
    }
    const overallAttendanceRate =
      totalEvaluated > 0 ? Math.round((present / totalEvaluated) * 100) : 0;

    return {
      totalClasses,
      totalStudents,
      overallAttendanceRate,
      activeClassesNow,
    };
  }

  // ── Admin: Active Classes ───────────────────────────────────────────────────

  async getAdminActiveClasses(): Promise<ActiveClassItemDto[]> {
    const { start: todayStart, end: todayEnd } = this.todayRange();

    const sessions = await this.prisma.classSession.findMany({
      where: {
        sessionStatus: { in: ['scheduled', 'ongoing', 'completed'] },
        sessionDate: { gte: todayStart, lt: todayEnd },
      },
      orderBy: { sessionDate: 'asc' },
      take: 50,
      select: {
        sessionId: true,
        sessionDate: true,
        sessionStatus: true,
        schedule: {
          select: {
            sectionId: true,
            startTime: true,
            endTime: true,
            room: { select: { room: true, building: true } },
            section: {
              select: {
                lecturer: { select: { fullName: true } },
                subject: { select: { name: true, code: true } },
              },
            },
          },
        },
      },
    });

    if (sessions.length === 0) return [];

    const sectionIds = [...new Set(sessions.map((s) => s.schedule.sectionId))];
    const sessionIds = sessions.map((s) => s.sessionId);

    const [enrollmentCounts, presentCounts] = await Promise.all([
      this.prisma.enrollment.groupBy({
        by: ['sectionId'],
        where: { sectionId: { in: sectionIds } },
        _count: { enrollmentId: true },
      }),
      this.prisma.attendance.groupBy({
        by: ['sessionId', 'status'],
        where: {
          sessionId: { in: sessionIds },
          status: { in: ['present', 'late'] },
        },
        _count: { attendanceId: true },
      }),
    ]);

    const enrollMap = new Map(
      enrollmentCounts.map((e) => [e.sectionId, e._count.enrollmentId]),
    );
    const presentMap = new Map<string, number>();
    for (const g of presentCounts) {
      presentMap.set(
        g.sessionId,
        (presentMap.get(g.sessionId) ?? 0) + g._count.attendanceId,
      );
    }

    return sessions.map((s) => {
      const totalEnrolled = enrollMap.get(s.schedule.sectionId) ?? 0;
      const presentCount = presentMap.get(s.sessionId) ?? 0;
      const progressPercentage =
        totalEnrolled > 0
          ? Math.round((presentCount / totalEnrolled) * 100)
          : 0;
      const eff = resolveEffectiveSessionStatus(
        s.sessionStatus,
        s.sessionDate,
        s.schedule.startTime,
        s.schedule.endTime,
      );
      const status = (eff === 'scheduled' ? 'upcoming' : eff) as 'upcoming' | 'ongoing' | 'completed';

      return {
        sessionId: s.sessionId,
        sectionId: s.schedule.sectionId,
        courseCode: s.schedule.section.subject.code,
        courseName: s.schedule.section.subject.name,
        roomCode: s.schedule.room.room,
        building: s.schedule.room.building ?? '',
        lecturerName: s.schedule.section.lecturer.fullName,
        scheduleTime: `${this.fmtTime(s.schedule.startTime)} – ${this.fmtTime(s.schedule.endTime)}`,
        status,
        presentCount,
        totalEnrolled,
        attendanceRatio: `${presentCount}/${totalEnrolled}`,
        progressPercentage,
      };
    });
  }

  // ── Lecturer Stats ──────────────────────────────────────────────────────────

  async getLecturerStats(
    lecturerId: string,
  ): Promise<LecturerStatsResponseDto> {
    const { start: todayStart, end: todayEnd } = this.todayRange();

    // All sections assigned to this lecturer
    const sections = await this.prisma.classSection.findMany({
      where: { lecturerId },
      select: { sectionId: true },
    });
    const sectionIds = sections.map((s) => s.sectionId);

    if (sectionIds.length === 0) {
      return {
        assignedClassesCount: 0,
        totalStudentsCount: 0,
        averageAttendanceRate: 0,
        todaySessionsCount: 0,
      };
    }

    const [totalStudentsCount, attendanceCounts, todaySessionsCount] =
      await Promise.all([
        // Distinct enrolled students across all assigned sections
        this.prisma.enrollment
          .groupBy({
            by: ['studentId'],
            where: { sectionId: { in: sectionIds } },
          })
          .then((rows) => rows.length),
        // Attendance status breakdown for all sessions in assigned sections
        this.prisma.attendance.groupBy({
          by: ['status'],
          where: {
            session: { schedule: { sectionId: { in: sectionIds } } },
          },
          _count: { attendanceId: true },
        }),
        // Today's sessions for this lecturer
        this.prisma.classSession.count({
          where: {
            sessionDate: { gte: todayStart, lt: todayEnd },
            schedule: { sectionId: { in: sectionIds } },
          },
        }),
      ]);

    let present = 0,
      totalEvaluated = 0;
    for (const g of attendanceCounts) {
      if (g.status === 'present' || g.status === 'late')
        present += g._count.attendanceId;
      if (g.status !== 'pending') totalEvaluated += g._count.attendanceId;
    }
    const averageAttendanceRate =
      totalEvaluated > 0 ? Math.round((present / totalEvaluated) * 100) : 0;

    return {
      assignedClassesCount: sectionIds.length,
      totalStudentsCount,
      averageAttendanceRate,
      todaySessionsCount,
    };
  }

  // ── Lecturer: Today's Sessions ─────────────────────────────────────────────

  async getLecturerTodaySessions(
    lecturerId: string,
  ): Promise<LecturerTodaySessionDto[]> {
    const { start: todayStart, end: todayEnd } = this.todayRange();

    const sessions = await this.prisma.classSession.findMany({
      where: {
        sessionDate: { gte: todayStart, lt: todayEnd },
        schedule: { section: { lecturerId } },
      },
      orderBy: { schedule: { startTime: 'asc' } },
      select: {
        sessionId: true,
        sessionDate: true,
        sessionStatus: true,
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
        schedule: {
          select: {
            sectionId: true,
            startTime: true,
            endTime: true,
            room: { select: { room: true, building: true } },
            section: {
              select: {
                subject: { select: { name: true, code: true } },
              },
            },
          },
        },
      },
    });

    if (sessions.length === 0) return [];

    const sectionIds = [...new Set(sessions.map((s) => s.schedule.sectionId))];
    const sessionIds = sessions.map((s) => s.sessionId);

    const [enrollmentCounts, presentCounts] = await Promise.all([
      this.prisma.enrollment.groupBy({
        by: ['sectionId'],
        where: { sectionId: { in: sectionIds } },
        _count: { enrollmentId: true },
      }),
      this.prisma.attendance.groupBy({
        by: ['sessionId', 'status'],
        where: {
          sessionId: { in: sessionIds },
          status: { in: ['present', 'late'] },
        },
        _count: { attendanceId: true },
      }),
    ]);

    const enrollMap = new Map(
      enrollmentCounts.map((e) => [e.sectionId, e._count.enrollmentId]),
    );
    const presentMap = new Map<string, number>();
    for (const g of presentCounts) {
      presentMap.set(
        g.sessionId,
        (presentMap.get(g.sessionId) ?? 0) + g._count.attendanceId,
      );
    }

    return sessions.map((s) => {
      const totalEnrolled = enrollMap.get(s.schedule.sectionId) ?? 0;
      const presentCount = presentMap.get(s.sessionId) ?? 0;
      const progressPercentage =
        totalEnrolled > 0
          ? Math.round((presentCount / totalEnrolled) * 100)
          : 0;
      const startTime = this.fmtTime(s.schedule.startTime);
      const endTime = this.fmtTime(s.schedule.endTime);
      const eff = resolveEffectiveSessionStatus(
        s.sessionStatus,
        s.sessionDate,
        s.schedule.startTime,
        s.schedule.endTime,
      );
      const status = (eff === 'scheduled' ? 'upcoming' : eff) as
        | 'upcoming'
        | 'ongoing'
        | 'completed'
        | 'cancelled';

      return {
        sessionId: s.sessionId,
        sectionId: s.schedule.sectionId,
        courseCode: s.schedule.section.subject.code,
        courseName: s.schedule.section.subject.name,
        roomCode: s.schedule.room.room,
        building: s.schedule.room.building ?? '',
        timeRange: `${startTime} – ${endTime}`,
        startTime,
        endTime,
        status,
        presentCount,
        totalEnrolled,
        attendanceRatio: `${presentCount}/${totalEnrolled}`,
        progressPercentage,
        validations: {
          networkEnabled: s.networkValidationEnabled ?? true,
          gpsEnabled: s.gpsValidationEnabled ?? true,
          faceEnabled: s.faceValidationEnabled ?? true,
        },
      };
    });
  }

  // ── Student Stats ───────────────────────────────────────────────────────────

  async getStudentStats(studentId: string): Promise<StudentStatsResponseDto> {
    // Find all enrollments with their section context
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId },
      select: {
        enrollmentId: true,
        sectionId: true,
        section: {
          select: {
            subject: { select: { name: true, code: true } },
          },
        },
      },
    });

    const enrollmentCount = enrollments.length;
    if (enrollmentCount === 0) {
      return {
        enrolledCoursesCount: 0,
        overallAttendanceRate: 0,
        totalPresent: 0,
        totalLate: 0,
        totalAbsent: 0,
        totalExcused: 0,
        atRiskCoursesCount: 0,
        atRiskCourses: [],
      };
    }

    const enrollmentIds = enrollments.map((e) => e.enrollmentId);
    const sectionIds = enrollments.map((e) => e.sectionId);

    // Get attendance status breakdown per enrollment
    const [statusGroups, totalSessionsPerSection] = await Promise.all([
      this.prisma.attendance.groupBy({
        by: ['enrollmentId', 'status'],
        where: { enrollmentId: { in: enrollmentIds } },
        _count: { attendanceId: true },
      }),
      this.prisma.classSession.groupBy({
        by: ['scheduleId'],
        where: { schedule: { sectionId: { in: sectionIds } } },
        _count: { sessionId: true },
      }),
    ]);

    // We need sectionId -> totalSessions mapping
    // scheduleId -> sectionId: get from schedule
    const schedules = await this.prisma.sectionSchedule.findMany({
      where: { sectionId: { in: sectionIds } },
      select: { scheduleId: true, sectionId: true },
    });
    const scheduleToSection = new Map(
      schedules.map((s) => [s.scheduleId, s.sectionId]),
    );

    // sectionId -> totalSessions
    const sectionSessionCount = new Map<string, number>();
    for (const g of totalSessionsPerSection) {
      const secId = scheduleToSection.get(g.scheduleId);
      if (secId) {
        sectionSessionCount.set(
          secId,
          (sectionSessionCount.get(secId) ?? 0) + g._count.sessionId,
        );
      }
    }

    // enrollment -> status counts
    const enrollStatusMap = new Map<string, Map<string, number>>();
    for (const g of statusGroups) {
      if (!enrollStatusMap.has(g.enrollmentId))
        enrollStatusMap.set(g.enrollmentId, new Map());
      enrollStatusMap.get(g.enrollmentId)!.set(g.status, g._count.attendanceId);
    }

    // Build aggregate totals and per-course at-risk analysis
    let totalPresent = 0,
      totalLate = 0,
      totalAbsent = 0,
      totalExcused = 0,
      totalEvaluated = 0;
    const atRiskCourses: AtRiskCourseDto[] = [];

    for (const e of enrollments) {
      const sm =
        enrollStatusMap.get(e.enrollmentId) ?? new Map<string, number>();
      const present = sm.get('present') ?? 0;
      const late = sm.get('late') ?? 0;
      const absent = sm.get('absent') ?? 0;
      const excused = sm.get('excused') ?? 0;

      totalPresent += present;
      totalLate += late;
      totalAbsent += absent;
      totalExcused += excused;
      totalEvaluated += present + late + absent + excused;

      // At-risk: absent rate > 20% of total sessions held
      const totalSessions = sectionSessionCount.get(e.sectionId) ?? 0;
      if (totalSessions > 0 && absent / totalSessions > 0.2) {
        const absentRate = Math.round((absent / totalSessions) * 100);
        atRiskCourses.push({
          sectionId: e.sectionId,
          subjectCode: e.section.subject.code,
          subjectName: e.section.subject.name,
          absentRate,
          warning: `Cảnh báo chuyên cần: ${absentRate}% vắng (>${20}% ngưỡng quy định).`,
        });
      }
    }

    const overallAttendanceRate =
      totalEvaluated > 0
        ? Math.round(((totalPresent + totalLate) / totalEvaluated) * 100)
        : 0;

    return {
      enrolledCoursesCount: enrollmentCount,
      overallAttendanceRate,
      totalPresent,
      totalLate,
      totalAbsent,
      totalExcused,
      atRiskCoursesCount: atRiskCourses.length,
      atRiskCourses,
    };
  }
}
