import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Job } from 'bullmq';
import { AttendanceStatus, CheckInMethod } from '../generated/prisma/enums';
import { PrismaService } from '../database/prisma.service';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_SUBMIT_JOB_NAME,
} from './constants/attendance-queue.constants';
import type {
  AttendanceSubmissionJobData,
  AttendanceSubmissionJobResult,
} from './types/attendance-job.types';

@Processor(ATTENDANCE_QUEUE_NAME)
@Injectable()
export class AttendanceProcessor extends WorkerHost {
  private readonly logger = new Logger(AttendanceProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(
    job: Job<AttendanceSubmissionJobData, AttendanceSubmissionJobResult>,
  ): Promise<AttendanceSubmissionJobResult> {
    if (job.name !== ATTENDANCE_SUBMIT_JOB_NAME) {
      throw new NotFoundException(`Unsupported attendance job: ${job.name}`);
    }

    const { studentId, sessionId, submittedBy, note, checkInMethod } = job.data;

    const session = await this.prisma.classSession.findUnique({
      where: { sessionId },
      select: {
        sessionId: true,
        schedule: {
          select: {
            sectionId: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException(`Class session ${sessionId} not found`);
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId,
        sectionId: session.schedule.sectionId,
      },
      select: {
        enrollmentId: true,
      },
    });

    if (!enrollment) {
      throw new NotFoundException(
        `Enrollment not found for student ${studentId}`,
      );
    }

    const attendance = await this.prisma.attendance.upsert({
      where: {
        enrollmentId_sessionId: {
          enrollmentId: enrollment.enrollmentId,
          sessionId,
        },
      },
      update: {
        updatedBy: submittedBy,
        note,
        checkInMethod: checkInMethod,
        status: AttendanceStatus.pending,
      },
      create: {
        enrollmentId: enrollment.enrollmentId,
        sessionId,
        updatedBy: submittedBy,
        note,
        checkInMethod: checkInMethod,
        status: AttendanceStatus.pending,
        checkedInAt: new Date(),
      },
      select: {
        attendanceId: true,
        status: true,
      },
    });

    this.logger.log(
      `Attendance job ${job.id} processed for session ${sessionId}`,
    );

    return {
      attendanceId: attendance.attendanceId,
      status: attendance.status,
    };
  }
}
