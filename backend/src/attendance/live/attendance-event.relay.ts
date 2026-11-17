import { Injectable, Logger } from '@nestjs/common';
import {
  InjectQueue,
  OnQueueEvent,
  QueueEventsHost,
  QueueEventsListener,
} from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { RedisService } from '../../redis/redis.service';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_SUBMIT_JOB_NAME,
} from '../constants/attendance-queue.constants';
import type {
  AttendanceSubmissionJobData,
  AttendanceSubmissionJobResult,
} from '../types/attendance-job.types';
import {
  ATTENDANCE_EVENTS_CHANNEL,
  AttendanceRealtimeEnvelope,
} from '../types/attendance-realtime.types';

/**
 * AttendanceEventRelay — publishes attendance outcomes to the Redis
 * realtime channel. Listens to BullMQ QueueEvents (Redis-backed, global)
 * so it works whether or not the worker runs in this process.
 *
 * Only terminal outcomes are published (completed / failed). Non-terminal
 * states never leave the queue.
 */
@QueueEventsListener(ATTENDANCE_QUEUE_NAME)
@Injectable()
export class AttendanceEventRelay extends QueueEventsHost {
  private readonly logger = new Logger(AttendanceEventRelay.name);

  constructor(
    @InjectQueue(ATTENDANCE_QUEUE_NAME)
    private readonly queue: Queue<
      AttendanceSubmissionJobData,
      AttendanceSubmissionJobResult
    >,
    private readonly redis: RedisService,
  ) {
    super();
  }

  @OnQueueEvent('completed')
  async onCompleted(event: { jobId: string }): Promise<void> {
    const job = await this.queue.getJob(event.jobId);
    if (!job || job.name !== ATTENDANCE_SUBMIT_JOB_NAME) return;
    const result = job.returnvalue;
    await this.publish({
      eventType: 'attendance-update',
      version: 1,
      publishedAt: new Date().toISOString(),
      jobId: event.jobId,
      studentId: job.data.studentId,
      sessionId: job.data.sessionId,
      attendanceId: result.attendanceId,
      status:
        result.status === 'present' || result.status === 'late'
          ? result.status
          : 'pending',
      failureReason: result.failureReason,
      checkInMethod: job.data.checkInMethod,
      checkedInAt: new Date().toISOString(),
      note: result.note,
      verificationSummary: result.verificationSummary,
    });
  }

  @OnQueueEvent('failed')
  async onFailed(event: {
    jobId: string;
    failedReason: string;
  }): Promise<void> {
    const job = await this.queue.getJob(event.jobId);
    if (!job || job.name !== ATTENDANCE_SUBMIT_JOB_NAME) return;
    await this.publish({
      eventType: 'attendance-update',
      version: 1,
      publishedAt: new Date().toISOString(),
      jobId: event.jobId,
      studentId: job.data.studentId,
      sessionId: job.data.sessionId,
      attendanceId: '',
      status: 'failed',
      failureReason: event.failedReason,
      checkInMethod: job.data.checkInMethod,
    });
  }

  private async publish(envelope: AttendanceRealtimeEnvelope): Promise<void> {
    try {
      await this.redis.publish(
        ATTENDANCE_EVENTS_CHANNEL,
        JSON.stringify(envelope),
      );
    } catch (err) {
      this.logger.error(
        `Failed to publish attendance event: ${(err as Error).message}`,
      );
    }
  }
}
