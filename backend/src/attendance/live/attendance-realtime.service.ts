import {
  ForbiddenException,
  Injectable,
  Logger,
  MessageEvent,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Observable, ReplaySubject, Subject, timer } from 'rxjs';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { AttendanceService } from '../attendance.service';
import {
  ATTENDANCE_EVENTS_CHANNEL,
  AttendanceRealtimeEnvelope,
  CheckinResultEventData,
  LiveAttendanceUpdateEvent,
  LiveRosterItem,
} from '../types/attendance-realtime.types';

export const JOB_EVENT_TIMEOUT_MS = 45_000;
export const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * AttendanceRealtimeService — SSE fan-out hub. Subscribes to the Redis
 * realtime channel once and routes envelopes to per-job and per-session
 * SSE subscribers local to this API instance.
 */
@Injectable()
export class AttendanceRealtimeService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(AttendanceRealtimeService.name);
  private readonly jobSubscribers = new Map<
    string,
    Set<Subject<MessageEvent>>
  >();
  private readonly sessionSubscribers = new Map<
    string,
    Set<Subject<MessageEvent>>
  >();
  private unsubscribeChannel: (() => void) | null = null;

  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
    private readonly attendanceService: AttendanceService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.unsubscribeChannel = await this.redis.subscribe(
      ATTENDANCE_EVENTS_CHANNEL,
      (message) => {
        this.handleChannelMessage(message);
      },
    );
  }

  onModuleDestroy(): void {
    this.unsubscribeChannel?.();
  }

  private handleChannelMessage(message: string): void {
    void (async () => {
      let envelope: AttendanceRealtimeEnvelope;
      try {
        const parsed = JSON.parse(message) as AttendanceRealtimeEnvelope;
        if (parsed.eventType !== 'attendance-update' || parsed.version !== 1)
          return;
        envelope = parsed;
      } catch {
        return;
      }
      this.dispatchToJobSubscribers(envelope);
      await this.dispatchToSessionSubscribers(envelope);
    })();
  }

  jobEvents(jobId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const subject = new ReplaySubject<MessageEvent>(1);
      const set =
        this.jobSubscribers.get(jobId) ?? new Set<Subject<MessageEvent>>();
      set.add(subject);
      this.jobSubscribers.set(jobId, set);

      const timeout = timer(JOB_EVENT_TIMEOUT_MS).subscribe(() =>
        subscriber.complete(),
      );
      subscriber.add(() => {
        timeout.unsubscribe();
        set.delete(subject);
        if (set.size === 0) this.jobSubscribers.delete(jobId);
      });

      void this.attendanceService.getJobStatus(jobId).then(
        (state) => {
          if (state.status === 'processing') {
            subscriber.add(subject.subscribe(subscriber));
          } else {
            subscriber.next({ type: 'checkin-result', data: state });
            subscriber.complete();
          }
        },
        () => {
          subscriber.next({
            type: 'checkin-result',
            data: { jobId, status: 'failed', failureReason: 'JOB_NOT_FOUND' },
          });
          subscriber.complete();
        },
      );
    });
  }

  sessionEvents(sessionId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const subject = new ReplaySubject<MessageEvent>(1);
      const set =
        this.sessionSubscribers.get(sessionId) ??
        new Set<Subject<MessageEvent>>();
      set.add(subject);
      this.sessionSubscribers.set(sessionId, set);

      subscriber.add(subject.subscribe(subscriber));
      subscriber.add(
        timer(HEARTBEAT_INTERVAL_MS, HEARTBEAT_INTERVAL_MS).subscribe(() => {
          subscriber.next({ type: 'ping', data: new Date().toISOString() });
        }),
      );
      subscriber.add(() => {
        set.delete(subject);
        if (set.size === 0) this.sessionSubscribers.delete(sessionId);
      });

      void this.loadRoster(sessionId).then(
        (roster) => subscriber.next({ type: 'snapshot', data: roster }),
        (err) => subscriber.error(err),
      );
    });
  }

  async assertLecturerOwnsSession(
    sessionId: string,
    lecturerId: string,
  ): Promise<void> {
    const session = await this.prisma.classSession.findFirst({
      where: { sessionId, schedule: { section: { lecturerId } } },
      select: { sessionId: true },
    });
    if (!session) {
      throw new ForbiddenException(
        `Lecturer does not teach session ${sessionId}`,
      );
    }
  }

  private dispatchToJobSubscribers(envelope: AttendanceRealtimeEnvelope): void {
    const set = this.jobSubscribers.get(envelope.jobId);
    if (!set || set.size === 0) return;
    const event: MessageEvent = {
      type: 'checkin-result',
      data: this.toCheckinResultEvent(envelope),
    };
    for (const subject of set) {
      subject.next(event);
      subject.complete();
    }
  }

  private async dispatchToSessionSubscribers(
    envelope: AttendanceRealtimeEnvelope,
  ): Promise<void> {
    const set = this.sessionSubscribers.get(envelope.sessionId);
    if (!set || set.size === 0) return;
    const identity = await this.prisma.enrollment.findFirst({
      where: {
        studentId: envelope.studentId,
        section: {
          sectionSchedules: {
            some: {
              classSessions: { some: { sessionId: envelope.sessionId } },
            },
          },
        },
      },
      select: {
        enrollmentId: true,
        student: { select: { fullName: true, username: true } },
      },
    });
    if (!identity) return;
    const event: MessageEvent = {
      type: 'attendance-update',
      data: {
        sessionId: envelope.sessionId,
        attendanceId: envelope.attendanceId,
        enrollmentId: identity.enrollmentId,
        studentId: envelope.studentId,
        fullName: identity.student.fullName,
        username: identity.student.username,
        status:
          envelope.status === 'present' ||
          envelope.status === 'late' ||
          envelope.status === 'excused'
            ? envelope.status
            : 'absent',
        failureReason: envelope.failureReason,
        checkedInAt: envelope.checkedInAt,
        checkInMethod: envelope.checkInMethod,
        note: envelope.note,
      } satisfies LiveAttendanceUpdateEvent,
    };
    for (const subject of set) {
      subject.next(event);
      if (
        envelope.checkInMethod !== 'MANUAL' &&
        envelope.note?.includes('PENDING_FACE_REVIEW')
      ) {
        subject.next({
          type: 'face-reregister-pending',
          data: {
            sessionId: envelope.sessionId,
            attendanceId: envelope.attendanceId,
            studentId: envelope.studentId,
            studentName: identity.student.fullName,
            mssv: identity.student.username,
            capturedAt: envelope.checkedInAt || new Date().toISOString(),
            status: envelope.status,
            note: envelope.note,
          },
        });
      }
    }
  }

  private toCheckinResultEvent(
    envelope: AttendanceRealtimeEnvelope,
  ): CheckinResultEventData {
    const status =
      envelope.status === 'present'
        ? 'present'
        : envelope.status === 'late'
          ? 'late'
          : envelope.status === 'failed'
            ? 'failed'
            : 'absent';
    return {
      jobId: envelope.jobId,
      status,
      attendanceStatus: envelope.status === 'pending' ? 'pending' : undefined,
      failureReason: envelope.failureReason,
      attendanceId: envelope.attendanceId || undefined,
      note: envelope.note,
      verificationSummary: envelope.verificationSummary,
    };
  }

  private async loadRoster(sessionId: string): Promise<LiveRosterItem[]> {
    const session = await this.prisma.classSession.findUnique({
      where: { sessionId },
      select: { schedule: { select: { sectionId: true } } },
    });
    if (!session) {
      throw new NotFoundException(`Class session ${sessionId} not found`);
    }
    const enrollments = await this.prisma.enrollment.findMany({
      where: { sectionId: session.schedule.sectionId },
      select: {
        enrollmentId: true,
        student: { select: { userId: true, fullName: true, username: true } },
        attendances: {
          where: { sessionId },
          orderBy: { updatedAt: 'desc' },
          take: 1,
          select: {
            status: true,
            checkedInAt: true,
            checkInMethod: true,
            note: true,
          },
        },
      },
    });
    return enrollments.map((e) => ({
      enrollmentId: e.enrollmentId,
      studentId: e.student.userId,
      fullName: e.student.fullName,
      username: e.student.username,
      status: e.attendances[0]?.status ?? 'pending',
      checkedInAt: e.attendances[0]?.checkedInAt?.toISOString() ?? undefined,
      checkInMethod: e.attendances[0]?.checkInMethod ?? undefined,
      note: e.attendances[0]?.note ?? undefined,
    }));
  }
}
