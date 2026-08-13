import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_QUEUE_RETRY_ATTEMPTS,
  ATTENDANCE_QUEUE_RETRY_DELAY_MS,
  ATTENDANCE_SUBMIT_JOB_NAME,
} from './constants/attendance-queue.constants';
import { SubmitAttendanceDto } from './dto/submit-attendance.dto';
import {
  AttendanceCheckInMethod,
  AttendanceHistoryDto,
  AttendanceQueuedResponse,
  AttendanceSubmissionJobData,
  AttendanceSubmissionJobResult,
  JobStatusResponse,
  TodaySessionDto,
} from './types/attendance-job.types';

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
  ) {}

  async enqueueCheckIn(
    studentId: string,
    dto: SubmitAttendanceDto,
    ipAddress: string,
  ): Promise<AttendanceQueuedResponse> {
    const jobId = `${studentId}-${dto.sessionId}`;

    // If a previous job with the same ID exists and is in a terminal 'failed'
    // state, remove it so BullMQ does not return the stale result.
    const existingJob = await this.attendanceQueue.getJob(jobId);
    if (existingJob) {
      const state = await existingJob.getState();
      if (state === 'active' || state === 'waiting') {
        this.logger.log(`Job ${jobId} is already ${state}, returning existing job`);
        return {
          jobId: String(existingJob.id),
          queue: ATTENDANCE_QUEUE_NAME,
          status: 'queued',
        };
      }

      // Xóa job cũ đã hoàn thành (hoặc failed) để lượt điểm danh mới được xử lý thực sự
      this.logger.log(`Removing previous completed/failed job ${jobId} to process fresh check-in attempt`);
      await existingJob.remove();
    }


    const job = await this.attendanceQueue.add(
      ATTENDANCE_SUBMIT_JOB_NAME,
      {
        studentId,
        sessionId: dto.sessionId,
        submittedBy: studentId,
        checkInMethod: dto.checkInMethod ?? 'SELF_CHECKIN',
        note: dto.note,
        ipAddress,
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
        removeOnComplete: {
          age: 60 * 60,
          count: 1_000,
        },
        removeOnFail: {
          age: 24 * 60 * 60,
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
      const result = job.returnvalue as AttendanceSubmissionJobResult;
      return {
        jobId,
        status: result.status === 'present' ? 'present' : 'absent',
        attendanceStatus: result.status,
        failureReason: result.failureReason,
        attendanceId: result.attendanceId,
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
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd   = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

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
        schedule: {
          select: {
            startTime: true,
            endTime: true,
            // Room model: field is "room" (display name), not "roomName"
            room: { select: { room: true, building: true } },
            section: {
              select: {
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
      select: { sessionId: true, status: true, checkedInAt: true },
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
        attendanceStatus: (attendance?.status ?? 'pending') as TodaySessionDto['attendanceStatus'],
        checkedInAt: attendance?.checkedInAt?.toISOString() ?? null,
        validations: {
          // DB columns are Boolean? (nullable) — default true per schema
          networkEnabled: session.networkValidationEnabled ?? true,
          gpsEnabled: session.gpsValidationEnabled ?? true,
          faceEnabled: session.faceValidationEnabled ?? true,
        },
      };
    });
  }

  /**
   * Retrieves the attendance history for a student across all their enrolled sections.
   */
  async getStudentAttendanceHistory(studentId: string): Promise<AttendanceHistoryDto[]> {
    const attendances = await this.prisma.attendance.findMany({
      where: {
        enrollment: { studentId },
        // Only return records that have a definitive status
        status: { in: ['present', 'late', 'absent', 'excused'] }
      },
      include: {
        session: {
          include: {
            schedule: {
              include: {
                section: {
                  include: {
                    subject: true,
                    semester: true
                  }
                }
              }
            }
          }
        },
        attendanceDetails: {
          orderBy: { capturedAt: 'desc' },
          take: 1
        }
      },
      orderBy: {
        checkedInAt: 'desc'
      }
    });

    return attendances.map((a): AttendanceHistoryDto => {
      const sessionDate = a.session.sessionDate;
      const checkedInDate = a.checkedInAt || sessionDate;
      const detail = a.attendanceDetails?.[0];
      
      const dayStr = checkedInDate.getDate().toString().padStart(2, '0');
      const monthStr = (checkedInDate.getMonth() + 1).toString().padStart(2, '0');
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
      };
    });
  }
}
