import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { AttendanceStatus, RecognitionResult } from '../generated/prisma/enums';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { NetworkService } from '../network/network.service';
import { GeofencingService } from '../geofencing/geofencing.service';
import { AiServiceClient } from '../ai-client/ai-client.service';
import {
  AiServiceUnavailableException,
  NoFaceDetectedException,
  MultipleFacesDetectedException,
  MaskDetectedException,
  SunglassesDetectedException,
  FaceNotFrontalException,
  LivenessFailedException,
} from '../ai-client/exceptions/ai-client.exceptions';
import { FaceRecognitionService } from '../face-recognition/face-recognition.service';
import { AttendanceStorageService } from './services/attendance-storage.service';
import { BiometricStorageService } from '../biometrics/services/biometric-storage.service';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_SUBMIT_JOB_NAME,
  ATTENDANCE_QUEUE_CONCURRENCY,
  CHECKIN_GRACE_PERIOD_MINUTES,
  CHECKIN_MAX_LATE_MINUTES,
} from './constants/attendance-queue.constants';
import { resolveAttendanceTimeWindows } from './utils/time-window.util';
import {
  buildVerificationSummary,
  type FaceVerificationStatus,
  type VerificationSummary,
  type SessionValidationFlags,
  type VerificationLayerOutcome,
} from './utils/verification-summary.util';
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
    private readonly attendanceStorage: AttendanceStorageService,
    private readonly biometricStorage: BiometricStorageService,
    private readonly configService: ConfigService,
  ) {
    super();
  }

  async process(
    job: Job<AttendanceSubmissionJobData, AttendanceSubmissionJobResult>,
  ): Promise<AttendanceSubmissionJobResult> {
    let verificationSummary: AttendanceSubmissionJobResult['verificationSummary'];
    const result = await this.processSubmission(job, (summary) => {
      // Keep this attempt's snapshot; never expose distance/location metadata.
      verificationSummary = {
        passedSteps: summary.passedSteps,
        totalSteps: summary.totalSteps,
        layers: summary.layers,
        faceStatus: summary.faceStatus,
        faceSimilarity: summary.faceSimilarity,
        gpsReason: summary.gpsReason,
        failureReason: summary.failureReason,
      };
    });
    return verificationSummary ? { ...result, verificationSummary } : result;
  }

  private async processSubmission(
    job: Job<AttendanceSubmissionJobData, AttendanceSubmissionJobResult>,
    captureSummary: (summary: VerificationSummary) => void,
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
      deviceInfo: rawDeviceInfo,
      gpsLat,
      gpsLng,
      imageBase64,
    } = job.data;

    const clientDeviceInfo = rawDeviceInfo || 'Mobile / PWA Check-in';

    const logCheckInAudit = async (
      status: 'success' | 'failed',
      failureReason?: string,
      extraDetails?: Record<string, unknown>,
    ) => {
      await this.prisma.auditLog
        ?.create({
          data: {
            actorId: studentId,
            sessionId,
            actionType: 'ATTENDANCE_CHECKIN',
            status,
            failureReason: failureReason ?? null,
            payloadDetails: {
              method: checkInMethod ?? 'SELF_CHECKIN',
              ip: ipAddress,
              userAgent: clientDeviceInfo,
              ...(gpsLat !== undefined ? { gpsLat } : {}),
              ...(gpsLng !== undefined ? { gpsLng } : {}),
              ...(extraDetails ?? {}),
            },
          },
        })
        ?.catch(() => {});
    };

    this.logger.log(
      `[Job ${job.id}] Processing check-in: student=${studentId} session=${sessionId}`,
    );

    // ── 0. Load session + room info ───────────────────────────────────────────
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
            roomId: true,
            startTime: true,
            section: {
              select: {
                earlyBufferMinutes: true,
                gracePeriodMinutes: true,
                maxLateMinutes: true,
                subject: {
                  select: {
                    code: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!session) {
      this.logger.warn(
        `[Job ${job.id}] ❌ Class session ${sessionId} not found`,
      );
      return {
        attendanceId: '',
        status: 'absent',
        failureReason: 'SESSION_NOT_FOUND',
      };
    }

    if (session.sessionStatus === 'cancelled') {
      this.logger.warn(
        `[Job ${job.id}] ❌ Class session ${sessionId} is cancelled`,
      );
      return {
        attendanceId: '',
        status: 'absent',
        failureReason: 'SESSION_CANCELLED',
      };
    }

    if (session.sessionStatus === 'completed') {
      this.logger.warn(
        `[Job ${job.id}] ❌ Class session ${sessionId} is completed`,
      );
      return {
        attendanceId: '',
        status: 'absent',
        failureReason: 'SESSION_COMPLETED',
      };
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId,
        sectionId: session.schedule.sectionId,
      },
      select: {
        enrollmentId: true,
        student: {
          select: {
            username: true,
          },
        },
      },
    });

    if (!enrollment) {
      this.logger.warn(
        `[Job ${job.id}] ❌ Enrollment not found for student ${studentId} in section ${session.schedule.sectionId}`,
      );
      return {
        attendanceId: '',
        status: 'absent',
        failureReason: 'NOT_ENROLLED',
      };
    }

    // ── Guard: Race-condition protection against MANUAL-locked or PRESENT records ──
    // A job may have been enqueued before the lecturer manually overrode the
    // attendance, or a re-attempt should not demote a student already marked PRESENT/LATE.
    const existingAttendance = await this.prisma.attendance.findUnique({
      where: {
        enrollmentId_sessionId: {
          enrollmentId: enrollment.enrollmentId,
          sessionId,
        },
      },
      select: { attendanceId: true, checkInMethod: true, status: true },
    });

    if (existingAttendance?.checkInMethod === 'MANUAL') {
      this.logger.warn(
        `[Job ${job.id}] ❌ Check-in BLOCKED: Attendance ${existingAttendance.attendanceId} is MANUAL-locked by a lecturer/admin. Skipping.`,
      );
      return {
        attendanceId: existingAttendance.attendanceId,
        status: existingAttendance.status ?? 'absent',
        failureReason: 'LOCKED_BY_MANUAL',
      };
    }

    if (
      existingAttendance?.status === AttendanceStatus.present ||
      existingAttendance?.status === AttendanceStatus.late
    ) {
      this.logger.log(
        `[Job ${job.id}] ℹ️ Check-in SKIPPED: Student ${studentId} is already marked ${existingAttendance.status}. Preserving record.`,
      );
      return {
        attendanceId: existingAttendance.attendanceId,
        status: existingAttendance.status,
      };
    }
    // ─────────────────────────────────────────────────────────────────────────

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
        checkInMethod: checkInMethod,
        status: AttendanceStatus.pending,
        checkedInAt: new Date(),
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
      select: { attendanceId: true, status: true },
    });

    const validations: SessionValidationFlags = {
      networkValidationEnabled: session.networkValidationEnabled !== false,
      gpsValidationEnabled: session.gpsValidationEnabled !== false,
      faceValidationEnabled: session.faceValidationEnabled !== false,
    };

    let gpsFailureReason: string | undefined;
    let gpsDistanceMetres: number | undefined;
    let gpsAllowedRadius: number | undefined;

    const toSummaryJson = (params: {
      network: VerificationLayerOutcome;
      gps: VerificationLayerOutcome;
      face: VerificationLayerOutcome;
      faceStatus: FaceVerificationStatus;
      faceSimilarity?: number | null;
      gpsReason?: string | null;
      gpsDistanceMetres?: number | null;
      failureReason?: string | null;
    }): Prisma.InputJsonValue => {
      const summary = buildVerificationSummary({
        validations,
        ...params,
        gpsDistanceMetres:
          params.gpsDistanceMetres ?? gpsDistanceMetres ?? null,
      });
      captureSummary(summary);
      return summary as unknown as Prisma.InputJsonValue;
    };

    const networkOutcome: VerificationLayerOutcome =
      validations.networkValidationEnabled ? 'passed' : 'skipped';
    let gpsOutcome: VerificationLayerOutcome = validations.gpsValidationEnabled
      ? 'passed'
      : 'skipped';
    let faceOutcome: VerificationLayerOutcome =
      validations.faceValidationEnabled ? 'passed' : 'skipped';
    let faceStatus: FaceVerificationStatus = validations.faceValidationEnabled
      ? 'matched'
      : 'skipped';

    // ── Layer 1: IP Verification ──────────────────────────────────────────────
    if (validations.networkValidationEnabled) {
      const ipAllowed = await this.networkService.isIpAllowed(ipAddress);
      if (!ipAllowed) {
        this.logger.warn(
          `[Job ${job.id}] ❌ Layer 1 (IP Check) FAILED: IP ${ipAddress} is not in allowed networks whitelist`,
        );
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: `[AUTO] IP_NOT_ALLOWED: ${ipAddress}`,
            verificationSummary: toSummaryJson({
              network: 'failed',
              gps: 'skipped',
              face: 'skipped',
              faceStatus: 'skipped',
              failureReason: 'IP_NOT_ALLOWED',
            }),
          },
          select: { attendanceId: true, status: true },
        });
        await logCheckInAudit('failed', 'IP_NOT_ALLOWED', {
          attendanceId: attendance.attendanceId,
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: 'IP_NOT_ALLOWED',
        };
      }
      this.logger.log(
        `[Job ${job.id}] 🌐 Layer 1 (IP Check) PASSED: ${ipAddress}`,
      );
    } else {
      this.logger.log(
        `[Job ${job.id}] 🌐 Layer 1 (IP Check) SKIPPED (disabled in session)`,
      );
    }

    // ── Layer 2: GPS Geofencing (Soft check: evaluated without early abort) ─

    if (validations.gpsValidationEnabled) {
      if (gpsLat === undefined || gpsLng === undefined) {
        gpsFailureReason = 'GPS_MISSING';
        gpsOutcome = 'warning';
        this.logger.warn(
          `[Job ${job.id}] ⚠️ Layer 2 (GPS Check): Coordinates not provided (soft check)`,
        );
      } else {
        const geoResult = await this.geofencingService.isStudentInRoomRange(
          session.schedule.roomId,
          gpsLat,
          gpsLng,
        );

        if (!geoResult.isWithinRange) {
          gpsFailureReason = geoResult.failureReason ?? 'OUT_OF_RANGE';
          gpsOutcome = 'warning';
          gpsDistanceMetres =
            gpsFailureReason === 'OUT_OF_RANGE' &&
            Number.isFinite(geoResult.distanceMetres)
              ? Number(geoResult.distanceMetres.toFixed(1))
              : undefined;
          gpsAllowedRadius = geoResult.allowedRadiusMetres;
          this.logger.warn(
            `[Job ${job.id}] ⚠️ Layer 2 (GPS Check): ${gpsFailureReason} ` +
              `(student distance=${gpsDistanceMetres ?? geoResult.distanceMetres.toFixed(1)}m > allowed radius=${gpsAllowedRadius}m)`,
          );
        } else {
          gpsDistanceMetres = Number.isFinite(geoResult.distanceMetres)
            ? Number(geoResult.distanceMetres.toFixed(1))
            : undefined;
          this.logger.log(
            `[Job ${job.id}] 📍 Layer 2 (GPS Check) PASSED: distance=${geoResult.distanceMetres.toFixed(1)}m (room radius: ${geoResult.allowedRadiusMetres}m)`,
          );
        }
      }
    } else {
      this.logger.log(
        `[Job ${job.id}] 📍 Layer 2 (GPS Check) SKIPPED (disabled in session)`,
      );
    }

    // ── Check if student has registered face in DB ───────────────────────────
    const studentFaceRows = await this.prisma.$queryRaw<
      Array<{ studentId: string }>
    >`
      SELECT student_id::text AS "studentId"
      FROM student_profile
      WHERE student_id = ${studentId}::uuid
        AND face_embedding IS NOT NULL
    `;
    const isFirstTimeRegistration = studentFaceRows.length === 0;

    // ── Layer 3: Face Recognition ─────────────────────────────────────────────
    let matchedConfidence: number | undefined;
    if (validations.faceValidationEnabled) {
      if (!imageBase64) {
        this.logger.warn(
          `[Job ${job.id}] ❌ Layer 3 (Face Check) FAILED: face image missing`,
        );
        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: `[AUTO] FACE_IMAGE_MISSING: image not provided${gpsFailureReason ? ` | ${gpsFailureReason}` : ''}`,
            verificationSummary: toSummaryJson({
              network: networkOutcome,
              gps: gpsOutcome,
              face: 'failed',
              faceStatus: 'failed',
              gpsReason: gpsFailureReason,
              failureReason: 'FACE_IMAGE_MISSING',
            }),
          },
          select: { attendanceId: true, status: true },
        });
        await logCheckInAudit('failed', 'FACE_IMAGE_MISSING', {
          attendanceId: attendance.attendanceId,
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: 'FACE_IMAGE_MISSING',
        };
      }

      this.logger.log(
        `[Job ${job.id}] 👤 Layer 3 (Face Check): Processing face image (${imageBase64.length} base64 chars)...`,
      );

      // Convert base64 to Buffer for AiServiceClient & AttendanceStorageService
      const imageBuffer = Buffer.from(imageBase64, 'base64');
      const subjectCode = session.schedule.section.subject?.code || 'GENERAL';
      const studentCode = enrollment.student?.username || studentId;
      const sessionDate = session.sessionDate;

      // Save encrypted check-in image to storage/attendance/<subject>/<date>/
      let savedImagePath: string | null = null;
      try {
        const bufferToSave = Buffer.from(imageBuffer);
        savedImagePath = await this.attendanceStorage.saveAttendancePhoto(
          subjectCode,
          sessionDate,
          studentCode,
          attendance.attendanceId,
          bufferToSave,
        );
      } catch (saveErr) {
        this.logger.error(
          `[Job ${job.id}] ⚠️ Failed to save encrypted attendance image: ${(saveErr as Error).message}`,
          (saveErr as Error).stack,
        );
      }

      // Step 3a: Liveness + embedding from FastAPI
      let embedding: number[];
      let livenessScore = 0.0;
      let maskScore = 0.0;
      let sunglassesScore = 0.0;
      try {
        const aiResult = await this.aiClient.verifyFace({ imageBuffer });
        embedding = aiResult.embedding;
        livenessScore = aiResult.realScore;
        maskScore = aiResult.maskScore;
        sunglassesScore = aiResult.sunglassesScore;
        this.logger.log(
          `[Job ${job.id}] 🛡️ Layer 3a (AI Service Liveness) PASSED: is_real=${aiResult.isReal}, real_score=${(aiResult.realScore * 100).toFixed(1)}% (fake_score=${(aiResult.fakeScore * 100).toFixed(1)}%), mask_score=${(aiResult.maskScore * 100).toFixed(1)}%, bbox=[${aiResult.bbox?.x1}, ${aiResult.bbox?.y1}, ${aiResult.bbox?.x2}, ${aiResult.bbox?.y2}]`,
        );
      } catch (err) {
        // Let AiServiceUnavailableException propagate — BullMQ will retry
        if (err instanceof AiServiceUnavailableException) {
          this.logger.error(
            `[Job ${job.id}] ⚠️ Layer 3a: AI service unavailable — will retry`,
          );
          throw err;
        }

        // All other AI errors (NoFace, MultipleFaces, LivenessFailed) → hard fail
        let reason = 'AI_ERROR';
        let recResult: RecognitionResult = RecognitionResult.failed;
        if (
          err instanceof NoFaceDetectedException ||
          err?.constructor?.name === 'NoFaceDetectedException'
        ) {
          reason = 'FACE_NOT_FOUND';
        } else if (err instanceof FaceNotFrontalException) {
          reason = 'FACE_NOT_FRONTAL';
        } else if (
          err instanceof MultipleFacesDetectedException ||
          err?.constructor?.name === 'MultipleFacesDetectedException'
        ) {
          reason = 'MULTIPLE_FACES';
        } else if (
          err instanceof MaskDetectedException ||
          err?.constructor?.name === 'MaskDetectedException'
        ) {
          reason = 'MASK_DETECTED';
        } else if (
          err instanceof SunglassesDetectedException ||
          err?.constructor?.name === 'SunglassesDetectedException'
        ) {
          reason = 'SUNGLASSES_DETECTED';
        } else if (
          err instanceof LivenessFailedException ||
          err?.constructor?.name === 'LivenessFailedException'
        ) {
          reason = 'LIVENESS_FAILED';
          recResult = RecognitionResult.spoof_detected;
        } else if (err instanceof Error) {
          reason = err.constructor.name;
        }

        this.logger.warn(
          `[Job ${job.id}] ❌ Layer 3a (AI Service) FAILED: ${reason} - ${err instanceof Error ? err.message : ''}`,
        );

        // Record failed telemetry if image was saved
        if (savedImagePath) {
          await this.recordAttendanceDetail(
            attendance.attendanceId,
            savedImagePath,
            0.0,
            recResult,
            ipAddress,
            gpsLat,
            gpsLng,
            session.schedule.roomId,
            rawDeviceInfo,
          );
        }

        attendance = await this.prisma.attendance.update({
          where: { attendanceId: attendance.attendanceId },
          data: {
            status: AttendanceStatus.pending,
            note: `[AUTO] ${reason}${gpsFailureReason ? ` | ${gpsFailureReason}` : ''}`,
            verificationSummary: toSummaryJson({
              network: networkOutcome,
              gps: gpsOutcome,
              face: 'failed',
              faceStatus: 'failed',
              gpsReason: gpsFailureReason,
              failureReason: reason,
            }),
          },
          select: { attendanceId: true, status: true },
        });
        await logCheckInAudit('failed', reason, {
          attendanceId: attendance.attendanceId,
        });
        return {
          attendanceId: attendance.attendanceId,
          status: attendance.status,
          failureReason: reason,
        };
      } finally {
        imageBuffer.fill(0);
      }

      // Step 3b: Branch based on First-Time Registration vs. Existing Profile Match
      if (isFirstTimeRegistration) {
        // Enforce anti-spoof checks on first-time registration
        if (maskScore >= 0.8) {
          this.logger.warn(
            `[Job ${job.id}] 😷 Mask detected during auto-registration: mask_score=${maskScore}`,
          );
          attendance = await this.prisma.attendance.update({
            where: { attendanceId: attendance.attendanceId },
            data: {
              status: AttendanceStatus.pending,
              note: `[AUTO] MASK_DETECTED${gpsFailureReason ? ` | ${gpsFailureReason}` : ''}`,
              verificationSummary: toSummaryJson({
                network: networkOutcome,
                gps: gpsOutcome,
                face: 'failed',
                faceStatus: 'failed',
                gpsReason: gpsFailureReason,
                failureReason: 'MASK_DETECTED',
              }),
            },
            select: { attendanceId: true, status: true },
          });
          return {
            attendanceId: attendance.attendanceId,
            status: attendance.status,
            failureReason: 'MASK_DETECTED',
          };
        }
        if (sunglassesScore >= 0.65) {
          this.logger.warn(
            `[Job ${job.id}] 🕶️ Sunglasses detected during auto-registration: sunglasses_score=${sunglassesScore}`,
          );
          attendance = await this.prisma.attendance.update({
            where: { attendanceId: attendance.attendanceId },
            data: {
              status: AttendanceStatus.pending,
              note: `[AUTO] SUNGLASSES_DETECTED${gpsFailureReason ? ` | ${gpsFailureReason}` : ''}`,
              verificationSummary: toSummaryJson({
                network: networkOutcome,
                gps: gpsOutcome,
                face: 'failed',
                faceStatus: 'failed',
                gpsReason: gpsFailureReason,
                failureReason: 'SUNGLASSES_DETECTED',
              }),
            },
            select: { attendanceId: true, status: true },
          });
          return {
            attendanceId: attendance.attendanceId,
            status: attendance.status,
            failureReason: 'SUNGLASSES_DETECTED',
          };
        }

        // Encrypt and save reference image to storage/biometrics/
        let newEncryptedPath: string | null = null;
        const bioBuffer = Buffer.from(imageBase64, 'base64');
        try {
          newEncryptedPath = await this.biometricStorage.encryptAndSave(
            studentId,
            bioBuffer,
          );
        } catch (saveErr) {
          this.logger.error(
            `[Job ${job.id}] ⚠️ Failed to save encrypted biometric reference image: ${(saveErr as Error).message}`,
          );
        } finally {
          bioBuffer.fill(0);
        }

        // Register face embedding in student_profile
        await this.faceRecognition.registerStudentFace(
          studentId,
          embedding,
          newEncryptedPath
            ? {
                encryptedImagePath: newEncryptedPath,
                imageMimeType: 'image/jpeg',
                imageSizeBytes: imageBuffer.length,
                matrixVersion: 1,
              }
            : undefined,
        );

        // Audit log biometric registration
        await this.prisma.auditLog
          ?.create({
            data: {
              actorId: studentId,
              sessionId,
              actionType: 'BIOMETRIC_REGISTER',
              status: 'success',
              payloadDetails: {
                autoRegister: true,
                matrixVersion: 1,
                livenessScore,
              },
            },
          })
          ?.catch(() => {});

        matchedConfidence = 1.0;
        faceOutcome = 'passed';
        faceStatus = 'auto_registered';

        if (savedImagePath) {
          await this.recordAttendanceDetail(
            attendance.attendanceId,
            savedImagePath,
            matchedConfidence,
            RecognitionResult.success,
            ipAddress,
            gpsLat,
            gpsLng,
            session.schedule.roomId,
            rawDeviceInfo,
          );
        }

        this.logger.log(
          `[Job ${job.id}] 📸 First-time check-in: biometrics automatically registered for student ${studentId}`,
        );
      } else if (job.data.isReRegistration) {
        // Enforce anti-spoof checks on re-registration
        if (maskScore >= 0.8) {
          this.logger.warn(
            `[Job ${job.id}] 😷 Mask detected during face re-registration: mask_score=${maskScore}`,
          );
          attendance = await this.prisma.attendance.update({
            where: { attendanceId: attendance.attendanceId },
            data: {
              status: AttendanceStatus.pending,
              note: `[AUTO] MASK_DETECTED${gpsFailureReason ? ` | ${gpsFailureReason}` : ''}`,
              verificationSummary: toSummaryJson({
                network: networkOutcome,
                gps: gpsOutcome,
                face: 'failed',
                faceStatus: 'failed',
                gpsReason: gpsFailureReason,
                failureReason: 'MASK_DETECTED',
              }),
            },
            select: { attendanceId: true, status: true },
          });
          return {
            attendanceId: attendance.attendanceId,
            status: attendance.status,
            failureReason: 'MASK_DETECTED',
          };
        }
        if (sunglassesScore >= 0.65) {
          this.logger.warn(
            `[Job ${job.id}] 🕶️ Sunglasses detected during face re-registration: sunglasses_score=${sunglassesScore}`,
          );
          attendance = await this.prisma.attendance.update({
            where: { attendanceId: attendance.attendanceId },
            data: {
              status: AttendanceStatus.pending,
              note: `[AUTO] SUNGLASSES_DETECTED${gpsFailureReason ? ` | ${gpsFailureReason}` : ''}`,
              verificationSummary: toSummaryJson({
                network: networkOutcome,
                gps: gpsOutcome,
                face: 'failed',
                faceStatus: 'failed',
                gpsReason: gpsFailureReason,
                failureReason: 'SUNGLASSES_DETECTED',
              }),
            },
            select: { attendanceId: true, status: true },
          });
          return {
            attendanceId: attendance.attendanceId,
            status: attendance.status,
            failureReason: 'SUNGLASSES_DETECTED',
          };
        }

        matchedConfidence = 1.0;
        faceOutcome = 'pending_review';
        faceStatus = 'pending_review';

        if (savedImagePath) {
          await this.recordAttendanceDetail(
            attendance.attendanceId,
            savedImagePath,
            matchedConfidence,
            RecognitionResult.success,
            ipAddress,
            gpsLat,
            gpsLng,
            session.schedule.roomId,
            rawDeviceInfo,
          );
        }

        this.logger.log(
          `[Job ${job.id}] 🔄 Face re-registration requested for student ${studentId} — queued for lecturer review`,
        );
      } else {
        // Step 3b: Match embedding against enrolled student's stored vector
        const faceResult = await this.faceRecognition.verifyStudentFace(
          studentId,
          embedding,
        );

        if (!faceResult.isMatch) {
          // Soft Check: If recognition failed, check if the student was wearing a mask
          const checkInThreshold = this.configService.get<number>(
            'maskDetection.checkInThreshold',
            0.7,
          );
          let effectiveFailureReason =
            faceResult.failureReason ?? 'FACE_RECOGNITION_BELOW_THRESHOLD';
          if (maskScore >= checkInThreshold) {
            this.logger.warn(
              `[Job ${job.id}] 😷 Mask detected during failed recognition: mask_score=${maskScore} >= threshold=${checkInThreshold}`,
            );
            effectiveFailureReason = 'MASK_DETECTED';
          }

          this.logger.warn(
            `[Job ${job.id}] ❌ Layer 3b (Face Recognition) REJECTED: failureReason=${effectiveFailureReason} | similarity=${(Number(faceResult.similarity) * 100).toFixed(2)}% | required threshold=${(Number(faceResult.minConfidenceThreshold) * 100).toFixed(1)}%`,
          );

          if (savedImagePath) {
            await this.recordAttendanceDetail(
              attendance.attendanceId,
              savedImagePath,
              faceResult.similarity ?? livenessScore,
              RecognitionResult.failed,
              ipAddress,
              gpsLat,
              gpsLng,
              session.schedule.roomId,
              rawDeviceInfo,
            );
          }

          attendance = await this.prisma.attendance.update({
            where: { attendanceId: attendance.attendanceId },
            data: {
              status: AttendanceStatus.pending,
              note: `[AUTO] ${effectiveFailureReason}${gpsFailureReason ? ` | ${gpsFailureReason}` : ''} (similarity: ${faceResult.similarity?.toFixed(4)})`,
              verificationSummary: toSummaryJson({
                network: networkOutcome,
                gps: gpsOutcome,
                face: 'failed',
                faceStatus: 'failed',
                faceSimilarity: faceResult.similarity ?? null,
                gpsReason: gpsFailureReason,
                failureReason: effectiveFailureReason,
              }),
            },
            select: { attendanceId: true, status: true },
          });
          await logCheckInAudit('failed', effectiveFailureReason, {
            attendanceId: attendance.attendanceId,
            confidence: faceResult.similarity,
            threshold: faceResult.minConfidenceThreshold,
            maskScore,
            gpsFailureReason,
          });
          return {
            attendanceId: attendance.attendanceId,
            status: attendance.status,
            failureReason: effectiveFailureReason,
          };
        }

        matchedConfidence = faceResult.similarity ?? 1.0;
        faceOutcome = 'passed';
        faceStatus = 'matched';

        this.logger.log(
          `[Job ${job.id}] ✅ Layer 3b (Face Recognition) MATCHED: similarity=${(Number(faceResult.similarity) * 100).toFixed(2)}% >= threshold=${(Number(faceResult.minConfidenceThreshold) * 100).toFixed(1)}%`,
        );

        // Record successful attendance detail
        if (savedImagePath) {
          await this.recordAttendanceDetail(
            attendance.attendanceId,
            savedImagePath,
            matchedConfidence,
            RecognitionResult.success,
            ipAddress,
            gpsLat,
            gpsLng,
            session.schedule.roomId,
            rawDeviceInfo,
          );
        }
      }
    } else {
      this.logger.log(
        `[Job ${job.id}] 👤 Layer 3 (Face Check) SKIPPED (disabled in session)`,
      );
    }

    // ── All layers passed → classify as PRESENT or LATE based on check-in time ─

    let finalStatus: AttendanceStatus = AttendanceStatus.present;
    let timeNote: string | undefined;

    if (session.schedule.startTime) {
      const timeWindows = resolveAttendanceTimeWindows({
        session,
        section: session.schedule.section,
      });

      // startTime is a Prisma @db.Time() — stored as DateTime with epoch date.
      // Extract hours/minutes from UTC values (time columns have no TZ offset).
      const startDate = new Date(session.schedule.startTime);
      const scheduledStartMinutes =
        startDate.getUTCHours() * 60 + startDate.getUTCMinutes();
      // Use UTC+7 (Vietnam/EIU campus) for time comparison
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const diff = currentMinutes - scheduledStartMinutes;

      if (diff <= timeWindows.gracePeriodMinutes) {
        finalStatus = AttendanceStatus.present;
      } else if (diff <= timeWindows.maxLateMinutes) {
        finalStatus = AttendanceStatus.late;
        timeNote = `[AUTO] LATE (+${diff}m)`;
      } else {
        // Race-condition failsafe: service-layer guard should have caught this
        // but handle gracefully if job was enqueued just before expiry.
        finalStatus = AttendanceStatus.absent;
        timeNote = `[AUTO] LATE_EXCEEDED (+${diff}m > ${timeWindows.maxLateMinutes}m)`;
      }
    }

    if (finalStatus !== AttendanceStatus.absent) {
      if (job.data.isReRegistration) {
        timeNote = timeNote
          ? `${timeNote} | [PENDING_FACE_REVIEW]`
          : '[AUTO] PENDING_FACE_REVIEW';
      } else if (isFirstTimeRegistration) {
        timeNote = timeNote
          ? `${timeNote} | [FIRST_TIME_AUTO_REGISTER]`
          : '[AUTO] FIRST_TIME_AUTO_REGISTER';
      }
      if (gpsFailureReason) {
        timeNote = timeNote
          ? `${timeNote} | [WARNING] ${gpsFailureReason}`
          : `[AUTO] [WARNING] ${gpsFailureReason}`;
      }
    }

    attendance = await this.prisma.attendance.update({
      where: { attendanceId: attendance.attendanceId },
      data: {
        status: finalStatus,
        // Replace the previous attempt's note even when this attempt has no warning.
        note: timeNote ?? null,
        verificationSummary: toSummaryJson({
          network: networkOutcome,
          gps: gpsOutcome,
          face: faceOutcome,
          faceStatus,
          faceSimilarity:
            faceStatus === 'matched' ? (matchedConfidence ?? null) : null,
          gpsReason: gpsFailureReason,
          failureReason:
            finalStatus === AttendanceStatus.absent ? 'LATE_EXCEEDED' : null,
        }),
      },
      select: { attendanceId: true, status: true },
    });

    await logCheckInAudit(
      finalStatus === AttendanceStatus.absent ? 'failed' : 'success',
      finalStatus === AttendanceStatus.absent ? 'LATE_EXCEEDED' : undefined,
      {
        attendanceId: attendance.attendanceId,
        attendanceStatus: finalStatus,
        ...(matchedConfidence !== undefined
          ? { confidence: matchedConfidence }
          : {}),
      },
    );

    this.logger.log(
      `[Job ${job.id}] 🎉 Check-in FULLY APPROVED: student=${studentId} session=${sessionId} -> Status: ${finalStatus.toUpperCase()}`,
    );

    return {
      attendanceId: attendance.attendanceId,
      status: attendance.status,
      note: timeNote,
    };
  }

  /**
   * Insert biometric and telemetry record into PostgreSQL attendance_details table.
   * Uses $executeRaw because student_location is a NOT NULL PostGIS geography column.
   */
  private async recordAttendanceDetail(
    attendanceId: string,
    imagePath: string,
    confidence: number,
    recognitionResult: RecognitionResult,
    ipAddress: string,
    gpsLat?: number,
    gpsLng?: number,
    roomId?: string,
    rawDeviceInfo?: string,
  ): Promise<void> {
    try {
      const isGpsProvided = gpsLat !== undefined && gpsLng !== undefined;
      const lat = gpsLat ?? 0;
      const lng = gpsLng ?? 0;
      const deviceInfo =
        rawDeviceInfo ||
        (isGpsProvided
          ? 'Mobile / PWA Check-in'
          : 'Mobile / PWA Check-in (GPS_NOT_REQUIRED)');

      if (isGpsProvided) {
        await this.prisma.$executeRaw`
          INSERT INTO attendance_details (
            detail_id,
            attendance_id,
            image_path,
            confidence,
            recognition_result,
            ip_address,
            student_location,
            device_info,
            captured_at
          )
          VALUES (
            uuidv7(),
            ${attendanceId}::uuid,
            ${imagePath}::varchar,
            ${confidence}::double precision,
            ${recognitionResult}::"RecognitionResult",
            ${ipAddress}::varchar,
            ST_SetSRID(
              ST_Point(${lng}::double precision, ${lat}::double precision),
              4326
            )::geography,
            ${deviceInfo}::varchar,
            NOW()
          )
        `;
      } else if (roomId) {
        // Fall back to room.location to prevent (0,0) in the Atlantic Ocean ("Null Island")
        await this.prisma.$executeRaw`
          INSERT INTO attendance_details (
            detail_id,
            attendance_id,
            image_path,
            confidence,
            recognition_result,
            ip_address,
            student_location,
            device_info,
            captured_at
          )
          VALUES (
            uuidv7(),
            ${attendanceId}::uuid,
            ${imagePath}::varchar,
            ${confidence}::double precision,
            ${recognitionResult}::"RecognitionResult",
            ${ipAddress}::varchar,
            COALESCE(
              (SELECT location FROM room WHERE room_id = ${roomId}::uuid),
              ST_SetSRID(ST_Point(0, 0), 4326)::geography
            ),
            ${deviceInfo}::varchar,
            NOW()
          )
        `;
      } else {
        await this.prisma.$executeRaw`
          INSERT INTO attendance_details (
            detail_id,
            attendance_id,
            image_path,
            confidence,
            recognition_result,
            ip_address,
            student_location,
            device_info,
            captured_at
          )
          VALUES (
            uuidv7(),
            ${attendanceId}::uuid,
            ${imagePath}::varchar,
            ${confidence}::double precision,
            ${recognitionResult}::"RecognitionResult",
            ${ipAddress}::varchar,
            ST_SetSRID(ST_Point(0, 0), 4326)::geography,
            ${deviceInfo}::varchar,
            NOW()
          )
        `;
      }
    } catch (err) {
      this.logger.error(
        `Failed to insert attendance_details for attendance ${attendanceId}: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }
}
