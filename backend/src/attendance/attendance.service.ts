import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_QUEUE_RETRY_ATTEMPTS,
  ATTENDANCE_QUEUE_RETRY_DELAY_MS,
  ATTENDANCE_SUBMIT_JOB_NAME,
} from './constants/attendance-queue.constants';
import { SubmitAttendanceDto } from './dto/submit-attendance.dto';
import type {
  AttendanceQueuedResponse,
  AttendanceSubmissionJobData,
  AttendanceSubmissionJobResult,
} from './types/attendance-job.types';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectQueue(ATTENDANCE_QUEUE_NAME)
    private readonly attendanceQueue: Queue<
      AttendanceSubmissionJobData,
      AttendanceSubmissionJobResult
    >,
  ) {}

  async enqueueCheckIn(
    studentId: string,
    dto: SubmitAttendanceDto,
    ipAddress: string,
  ): Promise<AttendanceQueuedResponse> {
    const jobId = `${studentId}:${dto.sessionId}`;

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
}
