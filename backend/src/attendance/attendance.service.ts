import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AiServiceClient } from '../ai-client/ai-client.service';
import { FaceRecognitionService } from '../face-recognition/face-recognition.service';
import { BiometricStorageService } from '../biometrics/services/biometric-storage.service';
import {
  FaceReviewActionResponseDto,
  FaceReviewItemDto,
} from './dto/face-review.dto';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_QUEUE_RETRY_ATTEMPTS,
  ATTENDANCE_QUEUE_RETRY_DELAY_MS,
  ATTENDANCE_SUBMIT_JOB_NAME,
  CHECKIN_EARLY_BUFFER_MINUTES,
  CHECKIN_MAX_LATE_MINUTES,
} from './constants/attendance-queue.constants';
import { SubmitAttendanceDto } from './dto/submit-attendance.dto';
import {
  AttendanceHistoryDto,
  AttendanceQueuedResponse,
  AttendanceSubmissionJobData,
  AttendanceSubmissionJobResult,
  JobStatusResponse,
  TodaySessionDto,
} from './types/attendance-job.types';
import { SessionAttendanceQueryDto } from './dto/session-attendance-query.dto';
import { SessionAttendanceDetailResponseDto } from './dto/session-attendance-response.dto';
import {
  BatchAttendanceOverrideDto,
  SingleAttendanceOverrideDto,
} from './dto/attendance-override.dto';
import {
  SessionControlsResponseDto,
  UpdateSessionControlsDto,
} from './dto/update-session-controls.dto';
import {
  ATTENDANCE_EVENTS_CHANNEL,
  ATTENDANCE_EVENTS_VERSION,
  AttendanceRealtimeEnvelope,
} from './types/attendance-realtime.types';
import { AttendanceStorageService } from './services/attendance-storage.service';
import { resolveEffectiveSessionStatus } from '../common/utils/session-status.util';
import {
  resolveAttendanceTimeWindows,
  validateTimeWindows,
} from './utils/time-window.util';
import {
  buildVerificationSummary,
  resolveVerificationSummary,
} from './utils/verification-summary.util';

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @InjectQueue(ATTENDANCE_QUEUE_NAME)
    private readonly attendanceQueue: Queue<
      AttendanceSubmissionJobData,
      AttendanceSubmissionJobResult
    >,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly attendanceStorage: AttendanceStorageService,
    @Optional() private readonly biometricStorage?: BiometricStorageService,
    @Optional() private readonly aiClient?: AiServiceClient,
    @Optional() private readonly faceRecognition?: FaceRecognitionService,
  ) {}

  async enqueueCheckIn(
    studentId: string,
    dto: SubmitAttendanceDto,
    ipAddress: string,
    deviceInfo?: string,
  ): Promise<AttendanceQueuedResponse> {
    // ── Guard 1: Verify Session status (cancelled / completed) ───────────────
    const session = await this.prisma.classSession.findUnique({
      where: { sessionId: dto.sessionId },
      select: {
        sessionId: true,
        sessionStatus: true,
        earlyBufferMinutes: true,
        gracePeriodMinutes: true,
        maxLateMinutes: true,
        schedule: {
          select: {
            startTime: true,
            section: {
              select: {
                earlyBufferMinutes: true,
                gracePeriodMinutes: true,
                maxLateMinutes: true,
              },
            },
          },
        },
      },
    });

    if (session) {
      if (session.sessionStatus === 'cancelled') {
        throw new BadRequestException(
          'SESSION_CANCELLED: Buổi học này đã bị hủy, không thể điểm danh.',
        );
      }
      if (session.sessionStatus === 'completed') {
        throw new BadRequestException(
          'SESSION_COMPLETED: Buổi học này đã kết thúc, không thể điểm danh.',
        );
      }

      // ── Time-window enforcement ──────────────────────────────────────────
      // Open gate = [startTime - earlyBufferMinutes, startTime + maxLateMinutes]
      if (session.schedule?.startTime) {
        const windows = resolveAttendanceTimeWindows({
          session,
          section: session.schedule.section,
        });
        // startTime is a Prisma @db.Time() — stored as DateTime with epoch date.
        const startDate = new Date(session.schedule.startTime);
        const scheduledStartMinutes =
          startDate.getUTCHours() * 60 + startDate.getUTCMinutes();
        const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
        const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
        const diff = currentMinutes - scheduledStartMinutes;

        if (diff < -windows.earlyBufferMinutes) {
          throw new BadRequestException(
            `SESSION_NOT_STARTED: Chưa đến giờ điểm danh. Hệ thống mở điểm danh từ ${windows.earlyBufferMinutes} phút trước giờ học.`,
          );
        }
        if (diff > windows.maxLateMinutes) {
          throw new BadRequestException(
            'CHECKIN_EXPIRED: Đã hết thời gian tự điểm danh. Vui lòng báo giảng viên để được hỗ trợ.',
          );
        }
      }
    }

    // ── Guard 2: Block if attendance was manually locked or already PRESENT ───
    // Query attendance record directly for this student & session
    const existingAttendance = await this.prisma.attendance.findFirst({
      where: {
        sessionId: dto.sessionId,
        enrollment: { studentId },
      },
      select: { checkInMethod: true, status: true },
    });

    if (existingAttendance?.checkInMethod === 'MANUAL') {
      this.logger.warn(
        `Student ${studentId} attempted to override MANUAL-locked attendance for session ${dto.sessionId}`,
      );
      throw new ConflictException(
        'LOCKED_BY_MANUAL: Giảng viên đã ghi nhận điểm danh thủ công. Vui lòng liên hệ giảng viên nếu cần điều chỉnh.',
      );
    }

    if (
      existingAttendance?.status === 'present' ||
      existingAttendance?.status === 'late'
    ) {
      this.logger.warn(
        `Student ${studentId} attempted to re-checkin for session ${dto.sessionId} while already marked ${existingAttendance.status}`,
      );
      throw new ConflictException(
        'ALREADY_CHECKED_IN: Bạn đã được ghi nhận có mặt trong buổi học này.',
      );
    }

    // ── Guard 3: Validate face re-registration prerequisites ─────────────────
    if (dto.isReRegistration) {
      const profileRows = await this.prisma.$queryRaw<unknown[]>`
        SELECT student_id
        FROM student_profile
        WHERE student_id = ${studentId}::uuid
          AND face_embedding IS NOT NULL
      `;
      if (!profileRows || profileRows.length === 0) {
        throw new BadRequestException(
          'INVALID_RE_REGISTRATION: Bạn chưa đăng ký khuôn mặt lần đầu.',
        );
      }

      if (!existingAttendance) {
        throw new BadRequestException(
          'INVALID_RE_REGISTRATION: Vui lòng thử quét khuôn mặt trước khi gửi ảnh mới.',
        );
      }
    }

    // Unique Job ID per submission attempt to prevent stale cache lockouts
    const timestamp = Date.now();
    const jobId = `${studentId}-${dto.sessionId}-${timestamp}`;

    const job = await this.attendanceQueue.add(
      ATTENDANCE_SUBMIT_JOB_NAME,
      {
        studentId,
        sessionId: dto.sessionId,
        submittedBy: studentId,
        checkInMethod: dto.checkInMethod ?? 'SELF_CHECKIN',
        note: dto.note,
        isReRegistration: dto.isReRegistration,
        ipAddress,
        ...(deviceInfo ? { deviceInfo } : {}),
        gpsLat: dto.gpsLat,
        gpsLng: dto.gpsLng,
        imageBase64: dto.imageBase64,
      },
      {
        jobId,
        attempts: ATTENDANCE_QUEUE_RETRY_ATTEMPTS,
        backoff: {
          type: 'exponential',
          delay: ATTENDANCE_QUEUE_RETRY_DELAY_MS,
        },
        // Giữ job trong Redis 5 phút (đủ thời gian cho SSE & Polling lấy kết quả),
        // sau đó tự động giải phóng RAM chứa chuỗi ảnh base64.
        removeOnComplete: {
          age: 300, // 5 phút
          count: 500,
        },
        removeOnFail: {
          age: 600, // 10 phút
          count: 500,
        },
      },
    );

    return {
      jobId: String(job.id ?? jobId),
      queue: ATTENDANCE_QUEUE_NAME,
      status: 'queued',
    };
  }

  /**

   * Lấy trạng thái xử lý của 1 job điểm danh từ BullMQ.
   * Frontend dùng để polling sau khi submit check-in.
   */
  async getJobStatus(jobId: string): Promise<JobStatusResponse> {
    const job = await this.attendanceQueue.getJob(jobId);

    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found or already expired`);
    }

    const state = await job.getState();

    if (state === 'waiting' || state === 'active' || state === 'delayed') {
      return { jobId, status: 'processing' };
    }

    if (state === 'completed') {
      const result = job.returnvalue;
      return {
        jobId,
        status:
          result.status === 'present' || result.status === 'late'
            ? result.status
            : 'absent',
        attendanceStatus: result.status,
        failureReason: result.failureReason,
        attendanceId: result.attendanceId,
        note: result.note,
        verificationSummary: result.verificationSummary,
      };
    }

    if (state === 'failed') {
      return {
        jobId,
        status: 'failed',
        failureReason: job.failedReason ?? 'UNKNOWN_ERROR',
      };
    }

    return { jobId, status: 'processing' };
  }

  /**
   * Lấy danh sách buổi học hôm nay của sinh viên kèm trạng thái điểm danh.
   * Dùng cho student dashboard và TimeStatusCard.
   */
  async getTodaySessions(studentId: string): Promise<TodaySessionDto[]> {
    // Calculate local date (UTC+7 for Vietnam / EIU campus)
    const now = new Date();
    const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
    const vnDate = new Date(vnMs);
    const y = vnDate.getUTCFullYear();
    const m = vnDate.getUTCMonth();
    const d = vnDate.getUTCDate();

    const todayStart = new Date(Date.UTC(y, m, d, 0, 0, 0, 0));
    const todayEnd = new Date(Date.UTC(y, m, d, 23, 59, 59, 999));

    // Tìm tất cả class sessions hôm nay mà student có enrolled
    const sessions = await this.prisma.classSession.findMany({
      where: {
        sessionDate: { gte: todayStart, lte: todayEnd },
        schedule: {
          section: {
            enrollments: { some: { studentId } },
          },
        },
      },
      select: {
        sessionId: true,
        sessionDate: true,
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
        earlyBufferMinutes: true,
        gracePeriodMinutes: true,
        maxLateMinutes: true,
        schedule: {
          select: {
            startTime: true,
            endTime: true,
            // Room model: field is "room" (display name), not "roomName"
            room: { select: { room: true, building: true } },
            section: {
              select: {
                earlyBufferMinutes: true,
                gracePeriodMinutes: true,
                maxLateMinutes: true,
                // Subject model: field is "name" and "code", not "subjectName"/"subjectCode"
                subject: {
                  select: { name: true, code: true },
                },
              },
            },
          },
        },
      },
      orderBy: { schedule: { startTime: 'asc' } },
    });

    if (sessions.length === 0) return [];

    // Lấy attendance của student cho các session hôm nay
    const sessionIds = sessions.map((s) => s.sessionId);
    const attendances = await this.prisma.attendance.findMany({
      where: {
        sessionId: { in: sessionIds },
        enrollment: { studentId },
      },
      select: {
        sessionId: true,
        status: true,
        checkedInAt: true,
        checkInMethod: true,
      },
    });
    const attendanceMap = new Map(attendances.map((a) => [a.sessionId, a]));

    return sessions.map((session) => {
      const attendance = attendanceMap.get(session.sessionId);

      // startTime/endTime lưu dạng DateTime (full ISO) — lấy phần HH:MM
      const fmt = (dt: Date | null | undefined): string =>
        dt ? dt.toISOString().slice(11, 16) : '--:--';

      return {
        sessionId: session.sessionId,
        subjectName: session.schedule.section.subject.name,
        subjectCode: session.schedule.section.subject.code,
        // Room model has field "room" for display name and "building"
        roomName: session.schedule.room
          ? `${session.schedule.room.room} (${session.schedule.room.building})`
          : 'N/A',
        startTime: fmt(session.schedule.startTime),
        endTime: fmt(session.schedule.endTime),
        attendanceStatus: attendance?.status ?? 'pending',
        checkedInAt: attendance?.checkedInAt?.toISOString() ?? null,
        // True when lecturer/admin manually locked this record — student cannot re-check-in
        isLockedByManual: attendance?.checkInMethod === 'MANUAL',
        validations: {
          // DB columns are Boolean? (nullable) — default true per schema
          networkEnabled: session.networkValidationEnabled ?? true,
          gpsEnabled: session.gpsValidationEnabled ?? true,
          faceEnabled: session.faceValidationEnabled ?? true,
        },
        timeWindows: resolveAttendanceTimeWindows({
          session,
          section: session.schedule.section,
        }),
      };
    });
  }

  /**
   * Retrieves the attendance history for a student across all their enrolled sections.
   */
  async getStudentAttendanceHistory(
    studentId: string,
  ): Promise<AttendanceHistoryDto[]> {
    const attendances = await this.prisma.attendance.findMany({
      where: {
        enrollment: { studentId },
        // Only return records that have a definitive status
        status: { in: ['present', 'late', 'absent', 'excused'] },
      },
      include: {
        session: {
          include: {
            schedule: {
              include: {
                section: {
                  include: {
                    subject: true,
                    semester: true,
                  },
                },
              },
            },
          },
        },
        attendanceDetails: {
          orderBy: { capturedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: {
        checkedInAt: 'desc',
      },
    });

    return attendances.map((a): AttendanceHistoryDto => {
      const sessionDate = a.session.sessionDate;
      const checkedInDate = a.checkedInAt || sessionDate;
      const detail = a.attendanceDetails?.[0];

      const dayStr = checkedInDate.getDate().toString().padStart(2, '0');
      const monthStr = (checkedInDate.getMonth() + 1)
        .toString()
        .padStart(2, '0');
      const yearStr = checkedInDate.getFullYear();
      const hoursStr = checkedInDate.getHours().toString().padStart(2, '0');
      const minsStr = checkedInDate.getMinutes().toString().padStart(2, '0');

      let method: AttendanceHistoryDto['method'] = 'face_recognition';
      if (a.updatedBy) method = 'manual'; // Overridden by admin/lecturer

      return {
        id: a.attendanceId,
        subject_name: a.session.schedule.section.subject.name,
        subject_code: a.session.schedule.section.subject.code,
        date: `${dayStr}/${monthStr}/${yearStr}`,
        time: `${hoursStr}:${minsStr}`,
        status: (a.status as any) || 'absent',
        method,
        confidence: detail?.confidence,
        semester: a.session.schedule.section.semester.semesterName,
        note: a.note ?? undefined,
      };
    });
  }

  // ── Get Session Attendance Roster ──────────────────────────────────────────

  async getSessionAttendance(
    sessionId: string,
    query: SessionAttendanceQueryDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer',
  ): Promise<SessionAttendanceDetailResponseDto> {
    // 1. Load session with full context
    const session = await this.prisma.classSession.findUnique({
      where: { sessionId },
      select: {
        sessionId: true,
        sessionDate: true,
        sessionStatus: true,
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
        earlyBufferMinutes: true,
        gracePeriodMinutes: true,
        maxLateMinutes: true,
        schedule: {
          select: {
            sectionId: true,
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            room: { select: { room: true } },
            section: {
              select: {
                lecturerId: true,
                earlyBufferMinutes: true,
                gracePeriodMinutes: true,
                maxLateMinutes: true,
                subject: { select: { name: true, code: true } },
              },
            },
          },
        },
      },
    });
    if (!session)
      throw new NotFoundException(`Class session ${sessionId} not found.`);

    // 2. Ownership check: lecturer must own the section
    if (
      actorRole === 'lecturer' &&
      session.schedule.section.lecturerId !== actorId
    ) {
      throw new ForbiddenException('You do not have access to this session.');
    }

    const sectionId = session.schedule.sectionId;
    const fmtTime = (dt: Date | null | undefined): string =>
      dt ? dt.toISOString().slice(11, 16) : '--:--';
    const fmtDate = (dt: Date): string => dt.toISOString().slice(0, 10);

    // 3. Fetch all enrollments for the section
    const enrollmentWhere: any = { sectionId };
    if (query.search) {
      enrollmentWhere.student = {
        OR: [
          { fullName: { contains: query.search, mode: 'insensitive' } },
          { username: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    const enrollments = await this.prisma.enrollment.findMany({
      where: enrollmentWhere,
      select: {
        enrollmentId: true,
        student: {
          select: {
            userId: true,
            username: true,
            fullName: true,
            email: true,
            avatarUrl: true,
            studentProfile: { select: { registeredAt: true } },
          },
        },
        attendances: {
          where: { sessionId },
          take: 1,
          select: {
            attendanceId: true,
            status: true,
            checkInMethod: true,
            checkedInAt: true,
            note: true,
            verificationSummary: true,
            updatedBy: true,
            updatedAt: true,
            attendanceDetails: {
              orderBy: { capturedAt: 'desc' },
              take: 1,
              select: {
                imagePath: true,
                confidence: true,
                recognitionResult: true,
                deviceInfo: true,
                ipAddress: true,
              },
            },
          },
        },
      },
      orderBy: { student: { fullName: 'asc' } },
    });

    // 4. Apply status filter after fetch (simpler than nested where for performance at small scale)
    const filteredEnrollments = query.status
      ? enrollments.filter((e) => {
          const att = e.attendances[0];
          const effectiveStatus = att?.status ?? 'pending';
          return effectiveStatus === query.status;
        })
      : enrollments;

    const validations = {
      networkValidationEnabled: session.networkValidationEnabled ?? true,
      gpsValidationEnabled: session.gpsValidationEnabled ?? true,
      faceValidationEnabled: session.faceValidationEnabled ?? true,
    };

    const distanceByAttendanceId = new Map<string, number>();
    const needsDistanceFallback =
      validations.gpsValidationEnabled &&
      typeof this.prisma.$queryRaw === 'function' &&
      filteredEnrollments.some((e) => {
        const att = e.attendances[0];
        if (!att || att.checkInMethod !== 'SELF_CHECKIN') return false;
        if (!att.attendanceDetails?.length) return false;
        const stored = att.verificationSummary as
          | { gpsDistanceMetres?: unknown }
          | null
          | undefined;
        return stored?.gpsDistanceMetres == null;
      });

    if (needsDistanceFallback) {
      const distanceRows = await this.prisma.$queryRaw<
        Array<{ attendanceId: string; distanceMetres: number }>
      >`
        SELECT DISTINCT ON (ad.attendance_id)
          ad.attendance_id::text AS "attendanceId",
          ROUND(ST_Distance(r.location, ad.student_location)::numeric, 1)::double precision AS "distanceMetres"
        FROM attendance_details ad
        JOIN attendance a ON a.attendance_id = ad.attendance_id
        JOIN class_session cs ON cs.session_id = a.session_id
        JOIN section_schedule ss ON ss.schedule_id = cs.schedule_id
        JOIN room r ON r.room_id = ss.room_id
        WHERE a.session_id = ${sessionId}::uuid
          AND r.location IS NOT NULL
          AND ad.student_location IS NOT NULL
          AND NOT (
            ST_X(ad.student_location::geometry) = 0
            AND ST_Y(ad.student_location::geometry) = 0
          )
          AND COALESCE(ad.device_info, '') NOT LIKE '%GPS_NOT_REQUIRED%'
          AND COALESCE(a.note, '') NOT LIKE '%GPS_MISSING%'
        ORDER BY ad.attendance_id, ad.captured_at DESC
      `;
      if (Array.isArray(distanceRows)) {
        for (const row of distanceRows) {
          const dist = Number(row.distanceMetres);
          if (Number.isFinite(dist) && dist >= 0) {
            distanceByAttendanceId.set(row.attendanceId, dist);
          }
        }
      }
    }

    // 5. Build student records
    const students = filteredEnrollments.map((e) => {
      const att = e.attendances[0] ?? null;
      const detail = att?.attendanceDetails?.[0] ?? null;
      const detailWithDistance = detail
        ? {
            ...detail,
            gpsDistanceMetres: att
              ? (distanceByAttendanceId.get(att.attendanceId) ?? null)
              : null,
          }
        : null;
      return {
        enrollmentId: e.enrollmentId,
        studentId: e.student.userId,
        mssv: e.student.username,
        name: e.student.fullName,
        email: e.student.email,
        avatarUrl: e.student.avatarUrl ?? null,
        faceRegistered: e.student.studentProfile?.registeredAt != null,
        attendanceId: att?.attendanceId ?? null,
        status: att?.status ?? 'pending',
        checkInMethod: att?.checkInMethod ?? null,
        checkedInAt: att?.checkedInAt?.toISOString() ?? null,
        note: att?.note ?? null,
        confidence: detail?.confidence ?? null,
        hasPhoto: Boolean(detail?.imagePath),
        recognitionResult: detail?.recognitionResult ?? null,
        verificationSummary: resolveVerificationSummary(
          att,
          detailWithDistance,
          validations,
        ),
        deviceInfo: detail?.deviceInfo ?? null,
        ipAddress: detail?.ipAddress ?? null,
        isOverridden: att?.checkInMethod === 'MANUAL' || att?.updatedBy != null,
        updatedBy: att?.updatedBy ?? null,
        updatedAt: att?.updatedAt?.toISOString() ?? null,
      };
    });

    // 6. Compute summary counts from all enrollments (not the filtered view)
    const totalStudents = enrollments.length;
    const counts = { present: 0, late: 0, absent: 0, excused: 0, pending: 0 };
    for (const e of enrollments) {
      const status = e.attendances[0]?.status ?? 'pending';
      if (status in counts) counts[status]++;
    }
    // Pending includes unrecorded enrollments
    const recorded =
      counts.present + counts.late + counts.absent + counts.excused;
    counts.pending = Math.max(0, totalStudents - recorded);

    return {
      session: {
        sessionId: session.sessionId,
        sectionId,
        subjectName: session.schedule.section.subject.name,
        subjectCode: session.schedule.section.subject.code,
        room: session.schedule.room.room,
        date: fmtDate(session.sessionDate),
        startTime: fmtTime(session.schedule.startTime),
        endTime: fmtTime(session.schedule.endTime),
        sessionStatus: resolveEffectiveSessionStatus(
          session.sessionStatus,
          session.sessionDate,
          session.schedule.startTime,
          session.schedule.endTime,
        ),
        validations: {
          networkValidationEnabled: session.networkValidationEnabled ?? true,
          gpsValidationEnabled: session.gpsValidationEnabled ?? true,
          faceValidationEnabled: session.faceValidationEnabled ?? true,
        },
        timeWindows: resolveAttendanceTimeWindows({
          session,
          section: session.schedule?.section,
        }),
      },
      summary: {
        totalStudents,
        presentCount: counts.present,
        lateCount: counts.late,
        absentCount: counts.absent,
        excusedCount: counts.excused,
        pendingCount: counts.pending,
      },
      students,
    };
  }

  // ── Override Single Attendance Record ──────────────────────────────────────

  async overrideSingleAttendance(
    attendanceId: string,
    dto: SingleAttendanceOverrideDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer',
  ): Promise<{ attendanceId: string; status: string; updatedAt: string }> {
    // 1. Load attendance with ownership chain
    const attendance = await this.prisma.attendance.findUnique({
      where: { attendanceId },
      select: {
        attendanceId: true,
        status: true,
        sessionId: true,
        enrollmentId: true,
        enrollment: { select: { studentId: true } },
        session: {
          select: {
            schedule: {
              select: {
                section: { select: { lecturerId: true } },
              },
            },
          },
        },
      },
    });
    if (!attendance)
      throw new NotFoundException(
        `Attendance record ${attendanceId} not found.`,
      );

    // 2. Ownership check
    if (
      actorRole === 'lecturer' &&
      attendance.session.schedule.section.lecturerId !== actorId
    ) {
      throw new ForbiddenException(
        'You do not have permission to modify this attendance record.',
      );
    }

    const previousStatus = attendance.status;
    const now = new Date();

    // 3. Update in transaction with audit log
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.attendance.update({
        where: { attendanceId },
        data: {
          status: dto.status,
          checkInMethod: 'MANUAL',
          updatedBy: actorId,
          updatedAt: now,
          checkedInAt: now,
        },
        select: {
          attendanceId: true,
          status: true,
          updatedAt: true,
          note: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'ATTENDANCE_OVERRIDE',
          status: 'success',
          sessionId: attendance.sessionId,
          payloadDetails: {
            attendanceId,
            targetStudentId: attendance.enrollment.studentId,
            previousStatus,
            newStatus: dto.status,
            reason: dto.reason,
            method: 'MANUAL',
          },
        },
      });

      return result;
    });

    // 4. Publish to Redis for live roster update
    const envelope: AttendanceRealtimeEnvelope = {
      eventType: 'attendance-update',
      version: ATTENDANCE_EVENTS_VERSION,
      publishedAt: now.toISOString(),
      jobId: `manual-${attendanceId}`,
      studentId: attendance.enrollment.studentId,
      sessionId: attendance.sessionId,
      attendanceId,
      status: dto.status,
      note: updated.note ?? undefined,
      checkInMethod: 'MANUAL',
      checkedInAt: now.toISOString(),
    };
    await this.redis.publish(
      ATTENDANCE_EVENTS_CHANNEL,
      JSON.stringify(envelope),
    );

    this.logger.log(
      `Actor ${actorId} overrode attendance ${attendanceId}: ${previousStatus} -> ${dto.status}`,
    );
    return {
      attendanceId: updated.attendanceId,
      status: updated.status,
      updatedAt: updated.updatedAt?.toISOString() ?? now.toISOString(),
    };
  }

  // ── Batch Override Attendance Records ──────────────────────────────────────

  async batchOverrideAttendance(
    sessionId: string,
    dto: BatchAttendanceOverrideDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer',
  ): Promise<{ overridden: number; failed: string[] }> {
    // 1. Verify session exists + ownership
    const session = await this.prisma.classSession.findUnique({
      where: { sessionId },
      select: {
        sessionId: true,
        schedule: {
          select: {
            sectionId: true,
            section: { select: { lecturerId: true } },
          },
        },
      },
    });
    if (!session)
      throw new NotFoundException(`Class session ${sessionId} not found.`);
    if (
      actorRole === 'lecturer' &&
      session.schedule.section.lecturerId !== actorId
    ) {
      throw new ForbiddenException(
        'You do not have permission to modify this session.',
      );
    }

    const sectionId = session.schedule.sectionId;
    const now = new Date();
    const overrideResults: {
      attendanceId: string;
      studentId: string;
      status: SingleAttendanceOverrideDto['status'];
      reason: string;
      note: string | null;
    }[] = [];
    const failed: string[] = [];

    // 2. Process each override item atomically
    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.records) {
        // Find enrollment for this student in the section
        const enrollment = await tx.enrollment.findFirst({
          where: { sectionId, studentId: item.studentId },
          select: { enrollmentId: true, studentId: true },
        });
        if (!enrollment) {
          failed.push(item.studentId);
          continue;
        }

        // Upsert attendance (create if not exists, update if exists)
        const attendance = await tx.attendance.upsert({
          where: {
            enrollmentId_sessionId: {
              enrollmentId: enrollment.enrollmentId,
              sessionId,
            },
          },
          create: {
            enrollmentId: enrollment.enrollmentId,
            sessionId,
            status: item.status,
            checkInMethod: 'MANUAL',
            updatedBy: actorId,
            updatedAt: now,
            checkedInAt: now,
          },
          update: {
            status: item.status,
            checkInMethod: 'MANUAL',
            updatedBy: actorId,
            updatedAt: now,
            checkedInAt: now,
          },
          select: { attendanceId: true, status: true, note: true },
        });

        overrideResults.push({
          attendanceId: attendance.attendanceId,
          studentId: item.studentId,
          status: item.status,
          reason: item.reason,
          note: attendance.note,
        });
      }

      // Audit log for the batch operation
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'ATTENDANCE_BATCH_OVERRIDE',
          status: 'success',
          sessionId,
          payloadDetails: {
            sessionId,
            overriddenCount: overrideResults.length,
            failedStudentIds: failed,
            records: overrideResults.map((r) => ({
              attendanceId: r.attendanceId,
              studentId: r.studentId,
              newStatus: r.status,
              reason: r.reason,
              method: 'MANUAL',
            })),
          },
        },
      });
    });

    // 3. Publish Redis events for each successfully overridden record
    for (const result of overrideResults) {
      const envelope: AttendanceRealtimeEnvelope = {
        eventType: 'attendance-update',
        version: ATTENDANCE_EVENTS_VERSION,
        publishedAt: now.toISOString(),
        jobId: `manual-batch-${result.attendanceId}`,
        studentId: result.studentId,
        sessionId,
        attendanceId: result.attendanceId,
        status: result.status,
        note: result.note ?? undefined,
        checkInMethod: 'MANUAL',
        checkedInAt: now.toISOString(),
      };
      await this.redis.publish(
        ATTENDANCE_EVENTS_CHANNEL,
        JSON.stringify(envelope),
      );
    }

    this.logger.log(
      `Actor ${actorId} batch-overrode ${overrideResults.length} records in session ${sessionId}`,
    );
    return { overridden: overrideResults.length, failed };
  }

  // ── Update Session Security Controls ─────────────────────────────────────────

  async updateSessionControls(
    sessionId: string,
    dto: UpdateSessionControlsDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer',
  ): Promise<SessionControlsResponseDto> {
    // 1. Validate at least one field is provided
    const fields = [
      'faceValidationEnabled',
      'gpsValidationEnabled',
      'networkValidationEnabled',
      'earlyBufferMinutes',
      'gracePeriodMinutes',
      'maxLateMinutes',
    ] as const;
    if (fields.every((f) => dto[f] === undefined)) {
      throw new BadRequestException(
        'At least one session control field must be provided.',
      );
    }

    validateTimeWindows(dto);

    // 2. Load session + ownership
    const session = await this.prisma.classSession.findUnique({
      where: { sessionId },
      select: {
        sessionId: true,
        sessionStatus: true,
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
        earlyBufferMinutes: true,
        gracePeriodMinutes: true,
        maxLateMinutes: true,
        schedule: {
          select: {
            section: {
              select: {
                lecturerId: true,
                earlyBufferMinutes: true,
                gracePeriodMinutes: true,
                maxLateMinutes: true,
              },
            },
          },
        },
      },
    });
    if (!session)
      throw new NotFoundException(`Class session ${sessionId} not found.`);
    if (
      actorRole === 'lecturer' &&
      session.schedule.section.lecturerId !== actorId
    ) {
      throw new ForbiddenException(
        'You do not have permission to modify this session.',
      );
    }

    const resolvedWindows = resolveAttendanceTimeWindows({
      session,
      section: session.schedule?.section,
    });
    const effectiveGrace =
      dto.gracePeriodMinutes !== undefined
        ? dto.gracePeriodMinutes
        : resolvedWindows.gracePeriodMinutes;
    const effectiveMaxLate =
      dto.maxLateMinutes !== undefined
        ? dto.maxLateMinutes
        : resolvedWindows.maxLateMinutes;

    if (effectiveGrace > effectiveMaxLate) {
      throw new BadRequestException(
        'gracePeriodMinutes cannot be greater than maxLateMinutes',
      );
    }

    const now = new Date();
    const previousControls = {
      faceValidationEnabled: session.faceValidationEnabled,
      gpsValidationEnabled: session.gpsValidationEnabled,
      networkValidationEnabled: session.networkValidationEnabled,
      earlyBufferMinutes: session.earlyBufferMinutes,
      gracePeriodMinutes: session.gracePeriodMinutes,
      maxLateMinutes: session.maxLateMinutes,
    };

    // 3. Update controls in transaction with audit log
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.classSession.update({
        where: { sessionId },
        data: {
          ...(dto.faceValidationEnabled !== undefined && {
            faceValidationEnabled: dto.faceValidationEnabled,
          }),
          ...(dto.gpsValidationEnabled !== undefined && {
            gpsValidationEnabled: dto.gpsValidationEnabled,
          }),
          ...(dto.networkValidationEnabled !== undefined && {
            networkValidationEnabled: dto.networkValidationEnabled,
          }),
          ...(dto.earlyBufferMinutes !== undefined && {
            earlyBufferMinutes: dto.earlyBufferMinutes,
          }),
          ...(dto.gracePeriodMinutes !== undefined && {
            gracePeriodMinutes: dto.gracePeriodMinutes,
          }),
          ...(dto.maxLateMinutes !== undefined && {
            maxLateMinutes: dto.maxLateMinutes,
          }),
          updatedAt: now,
        },
        select: {
          sessionId: true,
          sessionStatus: true,
          networkValidationEnabled: true,
          gpsValidationEnabled: true,
          faceValidationEnabled: true,
          earlyBufferMinutes: true,
          gracePeriodMinutes: true,
          maxLateMinutes: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'SESSION_CONTROLS_UPDATE',
          status: 'success',
          sessionId,
          payloadDetails: {
            sessionId,
            previousControls,
            newControls: {
              faceValidationEnabled: result.faceValidationEnabled,
              gpsValidationEnabled: result.gpsValidationEnabled,
              networkValidationEnabled: result.networkValidationEnabled,
              earlyBufferMinutes: result.earlyBufferMinutes,
              gracePeriodMinutes: result.gracePeriodMinutes,
              maxLateMinutes: result.maxLateMinutes,
            },
          },
        },
      });

      return result;
    });

    this.logger.log(`Actor ${actorId} updated session ${sessionId} controls`);
    return {
      sessionId: updated.sessionId,
      networkValidationEnabled: updated.networkValidationEnabled ?? true,
      gpsValidationEnabled: updated.gpsValidationEnabled ?? true,
      faceValidationEnabled: updated.faceValidationEnabled ?? true,
      earlyBufferMinutes: updated.earlyBufferMinutes,
      gracePeriodMinutes: updated.gracePeriodMinutes,
      maxLateMinutes: updated.maxLateMinutes,
      sessionStatus: updated.sessionStatus,
      updatedAt: updated.updatedAt?.toISOString() ?? now.toISOString(),
    };
  }

  // ── Decrypted Attendance Photo Retrieval ───────────────────────────────────

  /**
   * Retrieves and decrypts the captured check-in image for an attendance record.
   * Access control:
   *  - Student owner
   *  - Lecturer teaching the section
   *  - Admin
   */
  async getAttendanceImage(
    attendanceId: string,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const attendance = await this.prisma.attendance.findUnique({
      where: { attendanceId },
      select: {
        attendanceId: true,
        enrollment: {
          select: {
            studentId: true,
            section: {
              select: {
                lecturerId: true,
              },
            },
          },
        },
        attendanceDetails: {
          orderBy: { capturedAt: 'desc' },
          take: 1,
          select: {
            imagePath: true,
          },
        },
      },
    });

    if (!attendance) {
      throw new NotFoundException(
        `Attendance record ${attendanceId} not found.`,
      );
    }

    if (
      actorRole === 'student' &&
      attendance.enrollment.studentId !== actorId
    ) {
      throw new ForbiddenException(
        'Access denied: You can only view your own attendance images.',
      );
    }

    if (
      actorRole === 'lecturer' &&
      attendance.enrollment.section.lecturerId !== actorId
    ) {
      throw new ForbiddenException(
        'Access denied: You are not teaching this section.',
      );
    }

    const detail = attendance.attendanceDetails?.[0];
    if (!detail || !detail.imagePath) {
      throw new NotFoundException(
        `No check-in image found for attendance ${attendanceId}.`,
      );
    }

    const buffer = await this.attendanceStorage.decryptAttendancePhoto(
      detail.imagePath,
    );

    return {
      buffer,
      mimeType: 'image/jpeg',
    };
  }

  /**
   * Lấy danh sách các yêu cầu xét duyệt khuôn mặt mới trong buổi học.
   */
  async getPendingFaceReviews(
    sessionId: string,
    lecturerId: string,
    role: string,
  ): Promise<FaceReviewItemDto[]> {
    if (role === 'lecturer') {
      const session = await this.prisma.classSession.findUnique({
        where: { sessionId },
        select: {
          schedule: {
            select: { section: { select: { lecturerId: true } } },
          },
        },
      });
      if (!session) {
        throw new NotFoundException(`Session ${sessionId} not found`);
      }
      if (session.schedule?.section?.lecturerId !== lecturerId) {
        throw new ForbiddenException('Not authorized for this session');
      }
    }

    const attendances = await this.prisma.attendance.findMany({
      where: {
        sessionId,
        note: { contains: 'PENDING_FACE_REVIEW' },
        checkInMethod: 'SELF_CHECKIN',
      },
      include: {
        enrollment: {
          include: {
            student: {
              select: {
                userId: true,
                fullName: true,
                username: true,
              },
            },
          },
        },
        attendanceDetails: {
          orderBy: { capturedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { checkedInAt: 'desc' },
    });

    const studentIds = attendances.map((a) => a.enrollment.student.userId);
    let studentsWithFaceSet = new Set<string>();
    if (studentIds.length > 0) {
      const studentsWithFace = await this.prisma.$queryRaw<
        { studentId: string }[]
      >`
        SELECT student_id::text AS "studentId"
        FROM student_profile
        WHERE student_id = ANY(${studentIds}::uuid[])
          AND face_embedding IS NOT NULL
      `;
      studentsWithFaceSet = new Set(studentsWithFace.map((r) => r.studentId));
    }

    return attendances.map((att) => ({
      attendanceId: att.attendanceId,
      studentId: att.enrollment.student.userId,
      studentName: att.enrollment.student.fullName,
      mssv: att.enrollment.student.username,
      studentCode: att.enrollment.student.username,
      capturedAt:
        att.attendanceDetails?.[0]?.capturedAt?.toISOString() ??
        att.checkedInAt?.toISOString() ??
        new Date().toISOString(),
      submittedAt: att.checkedInAt?.toISOString() ?? new Date().toISOString(),
      status: att.status,
      note: att.note ?? undefined,
      hasOriginalFace: studentsWithFaceSet.has(att.enrollment.student.userId),
      hasCheckInPhoto: (att.attendanceDetails?.length ?? 0) > 0,
    }));
  }

  /**
   * Giảng viên chấp thuận cập nhật khuôn mặt mới cho sinh viên.
   * Ghi đè vector và ảnh mới vào student_profile, cập nhật note thành [FACE_APPROVED].
   */
  async approveFaceReview(
    sessionId: string,
    attendanceId: string,
    lecturerId: string,
    role: string,
  ): Promise<FaceReviewActionResponseDto> {
    const attendance = await this.prisma.attendance.findUnique({
      where: { attendanceId },
      include: {
        enrollment: {
          include: {
            student: {
              select: { userId: true, fullName: true, username: true },
            },
          },
        },
        session: {
          select: {
            networkValidationEnabled: true,
            gpsValidationEnabled: true,
            faceValidationEnabled: true,
            schedule: {
              select: { section: { select: { lecturerId: true } } },
            },
          },
        },
        attendanceDetails: {
          orderBy: { capturedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!attendance || attendance.sessionId !== sessionId) {
      throw new NotFoundException(
        `Attendance ${attendanceId} not found in session`,
      );
    }

    if (
      attendance.checkInMethod === 'MANUAL' ||
      !attendance.note?.includes('PENDING_FACE_REVIEW')
    ) {
      throw new BadRequestException(
        'Attendance record is not awaiting face review',
      );
    }

    if (
      role === 'lecturer' &&
      attendance.session.schedule?.section?.lecturerId !== lecturerId
    ) {
      throw new ForbiddenException('Not authorized for this session');
    }

    const studentId = attendance.enrollment.student.userId;
    const detail = attendance.attendanceDetails?.[0];
    if (!detail || !detail.imagePath) {
      throw new BadRequestException('No check-in photo found for face review');
    }

    // Decrypt the newly captured check-in photo
    const photoBuffer = await this.attendanceStorage.decryptAttendancePhoto(
      detail.imagePath,
    );

    try {
      let rawEmbedding: number[] = [];
      if (this.aiClient) {
        const aiResult = await this.aiClient.verifyFace({
          imageBuffer: photoBuffer,
        });
        rawEmbedding = aiResult.embedding;
      }

      if (!rawEmbedding || rawEmbedding.length === 0) {
        throw new BadRequestException(
          'Could not extract face embedding from check-in photo',
        );
      }

      let newEncryptedBioPath: string | null = null;
      if (this.biometricStorage) {
        newEncryptedBioPath = await this.biometricStorage.encryptAndSave(
          studentId,
          photoBuffer,
        );
      }

      if (this.faceRecognition && rawEmbedding.length > 0) {
        await this.faceRecognition.registerStudentFace(
          studentId,
          rawEmbedding,
          newEncryptedBioPath
            ? {
                encryptedImagePath: newEncryptedBioPath,
                imageMimeType: 'image/jpeg',
                imageSizeBytes: photoBuffer.length,
                matrixVersion: 1,
              }
            : undefined,
        );
      }
    } finally {
      photoBuffer.fill(0);
    }

    const now = new Date();
    const cleanNote = attendance.note
      ? attendance.note.replace('PENDING_FACE_REVIEW', 'FACE_APPROVED')
      : '[AUTO] FACE_APPROVED';

    const newStatus =
      attendance.status === 'absent' || attendance.status === 'pending'
        ? attendance.note?.includes('LATE') &&
          !attendance.note?.includes('LATE_EXCEEDED')
          ? 'late'
          : 'present'
        : attendance.status;

    const sessionValidations = {
      networkValidationEnabled:
        attendance.session.networkValidationEnabled ?? true,
      gpsValidationEnabled: attendance.session.gpsValidationEnabled ?? true,
      faceValidationEnabled: attendance.session.faceValidationEnabled ?? true,
    };
    const priorSummary = resolveVerificationSummary(
      attendance,
      detail,
      sessionValidations,
    );
    const updatedSummary = buildVerificationSummary({
      validations: sessionValidations,
      network:
        priorSummary?.layers.network ??
        (sessionValidations.networkValidationEnabled ? 'passed' : 'skipped'),
      gps:
        priorSummary?.layers.gps ??
        (sessionValidations.gpsValidationEnabled ? 'passed' : 'skipped'),
      face: 'passed',
      faceStatus: 'approved',
      gpsReason: priorSummary?.gpsReason ?? null,
      gpsDistanceMetres: priorSummary?.gpsDistanceMetres ?? null,
    });

    await this.prisma.attendance.update({
      where: { attendanceId },
      data: {
        status: newStatus,
        note: cleanNote,
        verificationSummary: updatedSummary as unknown as Prisma.InputJsonValue,
        updatedBy: lecturerId,
        updatedAt: now,
      },
    });

    await this.prisma.auditLog
      ?.create({
        data: {
          actorId: lecturerId,
          sessionId,
          actionType: 'FACE_REVIEW_APPROVE',
          status: 'success',
          payloadDetails: { studentId, attendanceId },
        },
      })
      ?.catch(() => {});

    // Broadcast realtime event
    const envelope: AttendanceRealtimeEnvelope = {
      eventType: 'attendance-update',
      version: ATTENDANCE_EVENTS_VERSION,
      publishedAt: now.toISOString(),
      jobId: `approve-face-${attendanceId}`,
      studentId,
      sessionId,
      attendanceId,
      status:
        newStatus === 'present' || newStatus === 'late' ? newStatus : 'pending',
      checkInMethod: attendance.checkInMethod ?? 'SELF_CHECKIN',
      checkedInAt: attendance.checkedInAt?.toISOString() ?? now.toISOString(),
      note: cleanNote,
    };

    await this.redis
      .publish(ATTENDANCE_EVENTS_CHANNEL, JSON.stringify(envelope))
      .catch((err) => {
        this.logger.error(
          `Failed to publish face approval event: ${(err as Error).message}`,
        );
      });

    return {
      success: true,
      message: 'Đã chấp thuận và cập nhật khuôn mặt thành công.',
      attendanceId,
      newStatus,
    };
  }

  /**
   * Giảng viên từ chối cập nhật khuôn mặt mới cho sinh viên.
   * Đổi trạng thái buổi học thành Vắng mặt (absent), cập nhật note thành [FACE_REJECTED].
   */
  async rejectFaceReview(
    sessionId: string,
    attendanceId: string,
    lecturerId: string,
    role: string,
  ): Promise<FaceReviewActionResponseDto> {
    const attendance = await this.prisma.attendance.findUnique({
      where: { attendanceId },
      include: {
        enrollment: {
          include: {
            student: {
              select: { userId: true, fullName: true, username: true },
            },
          },
        },
        session: {
          select: {
            networkValidationEnabled: true,
            gpsValidationEnabled: true,
            faceValidationEnabled: true,
            schedule: {
              select: { section: { select: { lecturerId: true } } },
            },
          },
        },
        attendanceDetails: {
          orderBy: { capturedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!attendance || attendance.sessionId !== sessionId) {
      throw new NotFoundException(
        `Attendance ${attendanceId} not found in session`,
      );
    }

    if (
      attendance.checkInMethod === 'MANUAL' ||
      !attendance.note?.includes('PENDING_FACE_REVIEW')
    ) {
      throw new BadRequestException(
        'Attendance record is not awaiting face review',
      );
    }

    if (
      role === 'lecturer' &&
      attendance.session.schedule?.section?.lecturerId !== lecturerId
    ) {
      throw new ForbiddenException('Not authorized for this session');
    }

    const studentId = attendance.enrollment.student.userId;
    const now = new Date();
    const cleanNote = attendance.note
      ? attendance.note.replace('PENDING_FACE_REVIEW', 'FACE_REJECTED')
      : '[AUTO] FACE_REJECTED';

    const sessionValidations = {
      networkValidationEnabled:
        attendance.session.networkValidationEnabled ?? true,
      gpsValidationEnabled: attendance.session.gpsValidationEnabled ?? true,
      faceValidationEnabled: attendance.session.faceValidationEnabled ?? true,
    };
    const detail = attendance.attendanceDetails?.[0] ?? null;
    const priorSummary = resolveVerificationSummary(
      attendance,
      detail,
      sessionValidations,
    );
    const updatedSummary = buildVerificationSummary({
      validations: sessionValidations,
      network:
        priorSummary?.layers.network ??
        (sessionValidations.networkValidationEnabled ? 'passed' : 'skipped'),
      gps:
        priorSummary?.layers.gps ??
        (sessionValidations.gpsValidationEnabled ? 'passed' : 'skipped'),
      face: 'failed',
      faceStatus: 'rejected',
      gpsReason: priorSummary?.gpsReason ?? null,
      gpsDistanceMetres: priorSummary?.gpsDistanceMetres ?? null,
      failureReason: 'FACE_REJECTED',
    });

    await this.prisma.attendance.update({
      where: { attendanceId },
      data: {
        status: 'absent',
        note: cleanNote,
        verificationSummary: updatedSummary as unknown as Prisma.InputJsonValue,
        updatedBy: lecturerId,
        updatedAt: now,
      },
    });

    await this.prisma.auditLog
      ?.create({
        data: {
          actorId: lecturerId,
          sessionId,
          actionType: 'FACE_REVIEW_REJECT',
          status: 'success',
          payloadDetails: { studentId, attendanceId },
        },
      })
      ?.catch(() => {});

    // Broadcast realtime event
    const envelope: AttendanceRealtimeEnvelope = {
      eventType: 'attendance-update',
      version: ATTENDANCE_EVENTS_VERSION,
      publishedAt: now.toISOString(),
      jobId: `reject-face-${attendanceId}`,
      studentId,
      sessionId,
      attendanceId,
      status: 'pending',
      failureReason: 'FACE_REJECTED',
      checkInMethod: attendance.checkInMethod ?? 'SELF_CHECKIN',
      checkedInAt: attendance.checkedInAt?.toISOString() ?? now.toISOString(),
      note: cleanNote,
    };

    await this.redis
      .publish(ATTENDANCE_EVENTS_CHANNEL, JSON.stringify(envelope))
      .catch((err) => {
        this.logger.error(
          `Failed to publish face rejection event: ${(err as Error).message}`,
        );
      });

    return {
      success: true,
      message: 'Đã từ chối và ghi nhận vắng mặt.',
      attendanceId,
      newStatus: 'absent',
    };
  }
}
