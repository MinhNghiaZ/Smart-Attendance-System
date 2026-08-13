import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Job } from 'bullmq';
import { AttendanceStatus, CheckInMethod } from '../generated/prisma/enums';
import { PrismaService } from '../database/prisma.service';
import { NetworkService } from '../network/network.service';
import { GeofencingService } from '../geofencing/geofencing.service';
import { AiServiceClient } from '../ai-client/ai-client.service';
import { AiServiceUnavailableException } from '../ai-client/exceptions/ai-client.exceptions';
import { FaceRecognitionService } from '../face-recognition/face-recognition.service';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_SUBMIT_JOB_NAME,
  ATTENDANCE_QUEUE_CONCURRENCY,
} from './constants/attendance-queue.constants';
import type {
  AttendanceSubmissionJobData,
  AttendanceSubmissionJobResult,
} from './types/attendance-job.types';

/**
 * AttendanceProcessor — BullMQ consumer that runs the 3-layer check-in pipeline:
 *
 *  Layer 1 — IP Verification  (NetworkService.isIpAllowed)
 *    ↓ FAIL → status=absent, reason=IP_NOT_ALLOWED, no retry
 *  Layer 2 — GPS Geofencing   (GeofencingService.isStudentInRoomRange)
 *    ↓ FAIL → status=absent, reason=OUT_OF_RANGE | ROOM_NOT_FOUND | INVALID_COORDS
 *  Layer 3 — Face Recognition (AiServiceClient + FaceRecognitionService)
 *    ↓ FAIL → status=absent, reason=NO_FACE | LIVENESS_FAILED | LOW_SIMILARITY | ...
 *  ALL PASS → status=present
 *
 * Session-level toggles (networkValidationEnabled, gpsValidationEnabled,
 * faceValidationEnabled) are loaded once from DB and skip the corresponding layer.
 *
 * BullMQ retry policy:
 *  - Only AiServiceUnavailableException (FastAPI 5xx / network error) is retryable.
 *  - All other failures (IP denied, GPS out of range, face mismatch) are
 *    hard failures — the job is marked failed without retry.
 */
@Processor(ATTENDANCE_QUEUE_NAME, {
  concurrency: ATTENDANCE_QUEUE_CONCURRENCY,
})
@Injectable()
export class AttendanceProcessor extends WorkerHost {
  private readonly logger = new Logger(AttendanceProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly networkService: NetworkService,
    private readonly geofencingService: GeofencingService,
    private readonly aiClient: AiServiceClient,
    private readonly faceRecognition: FaceRecognitionService,
  ) {
    super();
  }

  async process(
    job: Job<AttendanceSubmissionJobData, AttendanceSubmissionJobResult>,
  ): Promise<AttendanceSubmissionJobResult> {
    if (job.name !== ATTENDANCE_SUBMIT_JOB_NAME) {
      throw new NotFoundException(`Unsupported attendance job: ${job.name}`);
    }

    const {
      studentId,
      sessionId,
      submittedBy,
      note,
      checkInMethod,
      ipAddress,
      gpsLat,
      gpsLng,
      imageBase64,
    } = job.data;

    this.logger.log(
      `[Job ${job.id}] Processing check-in: student=${studentId} session=${sessionId}`,
    );

    // ── 0. Load session + room info ───────────────────────────────────────────
    const session = await this.prisma.classSession.findUnique({
      where: { sessionId },
      select: {
        sessionId: true,
        networkValidationEnabled: true,
        gpsValidationEnabled: true,
        faceValidationEnabled: true,
        schedule: {
          select: {
            sectionId: true,
            roomId: true,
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
      select: { enrollmentId: true },
    });

    if (!enrollment) {
      throw new NotFoundException(
        `Enrollment not found for student ${studentId} in section ${session.schedule.sectionId}`,
      );
    }

    // Create/update the attendance record at pending status first.
    // This gives the student a record even if validation fails.
    let attendance = await this.prisma.attendance.upsert({
      where: {
        enrollmentId_sessionId: {
          enrollmentId: enrollment.enrollmentId,
          sessionId,
        },
      },
      update: {
        updatedBy: submittedBy,
        note,
        checkInMethod: checkInMethod as CheckInMethod,
        status: AttendanceStatus.pending,
        checkedInAt: new Date(),
      },
      create: {
        enrollmentId: enrollment.enrollmentId,
        sessionId,
        updatedBy: submittedBy,
        note,
        checkInMethod: checkInMethod as CheckInMethod,
        status: AttendanceStatus.pending,
        checkedInAt: new Date(),
      },
      select: { attendanceId: true, status: true },
    });

    // ── Layer 1: IP Verification ──────────────────────────────────────────────
    if (session.networkValidationEnabled !== false) {
      this.logger.debug(`[Job ${job.id}] Layer 1: IP check for ${ipAddress}`);
      const ipAllowed = await this.networkService.isIpAllowed(ipAddress);
      if (!ipAllowed) {
        this.logger.warn(
          `[Job ${job.id}] Layer 1 FAILED: IP ${ipAddress} not in allowed networks`,
        );
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: `[AUTO] IP_NOT_ALLOWED: ${ipAddress}`,
          },
          select: { attendanceId: true, status: true },
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: 'IP_NOT_ALLOWED',
        };
      }
      this.logger.debug(`[Job ${job.id}] Layer 1 PASSED`);
    } else {
      this.logger.debug(`[Job ${job.id}] Layer 1: IP check SKIPPED (disabled)`);
    }

    // ── Layer 2: GPS Geofencing ───────────────────────────────────────────────
    if (session.gpsValidationEnabled !== false) {
      if (gpsLat === undefined || gpsLng === undefined) {
        this.logger.warn(
          `[Job ${job.id}] Layer 2 FAILED: GPS coordinates missing`,
        );
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: '[AUTO] GPS_MISSING: coordinates not provided',
          },
          select: { attendanceId: true, status: true },
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: 'GPS_MISSING',
        };
      }

      this.logger.debug(
        `[Job ${job.id}] Layer 2: GPS check lat=${gpsLat} lng=${gpsLng} room=${session.schedule.roomId}`,
      );
      const geoResult = await this.geofencingService.isStudentInRoomRange(
        session.schedule.roomId,
        gpsLat,
        gpsLng,
      );

      if (!geoResult.isWithinRange) {
        this.logger.warn(
          `[Job ${job.id}] Layer 2 FAILED: ${geoResult.failureReason} ` +
            `(distance=${geoResult.distanceMetres.toFixed(1)}m, radius=${geoResult.allowedRadiusMetres}m)`,
        );
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: `[AUTO] ${geoResult.failureReason}: ${geoResult.distanceMetres.toFixed(1)}m from room (allowed: ${geoResult.allowedRadiusMetres}m)`,
          },
          select: { attendanceId: true, status: true },
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: geoResult.failureReason,
        };
      }
      this.logger.debug(
        `[Job ${job.id}] Layer 2 PASSED (${geoResult.distanceMetres.toFixed(1)}m from room)`,
      );
    } else {
      this.logger.debug(`[Job ${job.id}] Layer 2: GPS check SKIPPED (disabled)`);
    }

    // ── Layer 3: Face Recognition ─────────────────────────────────────────────
    if (session.faceValidationEnabled !== false) {
      if (!imageBase64) {
        this.logger.warn(
          `[Job ${job.id}] Layer 3 FAILED: face image missing`,
        );
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: '[AUTO] FACE_IMAGE_MISSING: image not provided',
          },
          select: { attendanceId: true, status: true },
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: 'FACE_IMAGE_MISSING',
        };
      }

      this.logger.debug(`[Job ${job.id}] Layer 3: Face check`);

      // Convert base64 to Buffer for AiServiceClient
      const imageBuffer = Buffer.from(imageBase64, 'base64');

      // Step 3a: Liveness + embedding from FastAPI
      // AiServiceUnavailableException is the ONLY retryable error —
      // BullMQ will retry the job. All other exceptions (NoFace, Liveness, etc.)
      // are caught below and treated as hard failures.
      let embedding: number[];
      try {
        const aiResult = await this.aiClient.verifyFace({ imageBuffer });
        embedding = aiResult.embedding;
        this.logger.debug(
          `[Job ${job.id}] Layer 3a PASSED: liveness ok, embedding received`,
        );
      } catch (err) {
        // Let AiServiceUnavailableException propagate — BullMQ will retry
        if (err instanceof AiServiceUnavailableException) {
          this.logger.error(
            `[Job ${job.id}] Layer 3a: AI service unavailable — will retry`,
          );
          throw err;
        }

        // All other AI errors (NoFace, MultipleFaces, LivenessFailed) → hard fail
        const reason =
          err instanceof Error ? err.constructor.name : 'AI_ERROR';
        this.logger.warn(`[Job ${job.id}] Layer 3a FAILED: ${reason}`);
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: `[AUTO] ${reason}`,
          },
          select: { attendanceId: true, status: true },
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: reason,
        };
      }

      // Step 3b: Match embedding against enrolled student's stored vector
      const faceResult = await this.faceRecognition.verifyStudentFace(
        studentId,
        embedding,
      );

      if (!faceResult.isMatch) {
        this.logger.warn(
          `[Job ${job.id}] Layer 3b FAILED: ${faceResult.failureReason} ` +
            `(similarity=${faceResult.similarity?.toFixed(4) ?? 'N/A'})`,
        );
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: `[AUTO] ${faceResult.failureReason} (similarity: ${faceResult.similarity?.toFixed(4)})`,
          },
          select: { attendanceId: true, status: true },
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: faceResult.failureReason,
        };
      }
      this.logger.debug(
        `[Job ${job.id}] Layer 3b PASSED (similarity=${faceResult.similarity?.toFixed(4)})`,
      );
    } else {
      this.logger.debug(`[Job ${job.id}] Layer 3: Face check SKIPPED (disabled)`);
    }

    // ── All layers passed → mark PRESENT ─────────────────────────────────────
    attendance = await this.prisma.attendance.update({
      where: { attendanceId: attendance.attendanceId },
      data: { status: AttendanceStatus.present },
      select: { attendanceId: true, status: true },
    });

    this.logger.log(
      `[Job ${job.id}] ✅ Check-in APPROVED: student=${studentId} session=${sessionId}`,
    );

    return {
      attendanceId: attendance.attendanceId,
      status: attendance.status,
    };
  }
}
