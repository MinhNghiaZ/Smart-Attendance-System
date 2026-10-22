import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiServiceClient } from '../ai-client/ai-client.service';
import {
  AiServiceUnavailableException,
  LivenessFailedException,
  MaskDetectedException,
  SunglassesDetectedException,
  MultipleFacesDetectedException,
  NoFaceDetectedException,
} from '../ai-client/exceptions/ai-client.exceptions';
import { PrismaService } from '../database/prisma.service';
import { FaceRecognitionService } from '../face-recognition/face-recognition.service';
import { BiometricStorageService } from './services/biometric-storage.service';
import { BiometricRegisterResponseDto } from './dto/biometric-register-response.dto';

/** Supported upload MIME types and their magic byte signatures. */
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Maximum accepted file size in bytes (5 MB). */
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/** Current orthogonal matrix version used when registering. */
const CURRENT_MATRIX_VERSION = 1;

/**
 * BiometricsService — orchestrates the biometric face registration pipeline.
 *
 * Registration Flow
 * ─────────────────
 *  1. Validate MIME type (magic bytes) and file size.
 *  2. Call FastAPI AI service → liveness check + embedding extraction.
 *  3. Encrypt original image with AES-256-GCM → write to filesystem atomically.
 *  4. Call FaceRecognitionService.registerStudentFace (applies orthogonal
 *     transform internally, writes transformed embedding + image metadata).
 *  5. Write audit log.
 *  6. On any DB failure: delete encrypted file from disk (rollback).
 *
 * Callers pass RAW embeddings — transformation is encapsulated in
 * FaceRecognitionService and never performed outside it.
 */
@Injectable()
export class BiometricsService {
  private readonly logger = new Logger(BiometricsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiClient: AiServiceClient,
    private readonly faceRecognition: FaceRecognitionService,
    private readonly storage: BiometricStorageService,
    private readonly configService: ConfigService,
  ) {}

  // ── Registration ────────────────────────────────────────────────────────────

  /**
   * Register or update a student's biometric reference image.
   *
   * @param studentId   UUID of the student being registered.
   * @param fileBuffer  Raw image bytes from the upload (Multer memoryStorage).
   * @param mimeType    MIME type declared by the upload ('image/jpeg', etc.).
   * @returns           Registration response with metadata and liveness score.
   */
  async registerFace(
    studentId: string,
    fileBuffer: Buffer,
    mimeType: string,
  ): Promise<BiometricRegisterResponseDto> {
    // ── 1. Input validation ───────────────────────────────────────────────────
    this.validateMimeType(mimeType);
    this.validateFileSize(fileBuffer);
    this.validateMagicBytes(fileBuffer, mimeType);

    // ── 2. Load current profile (verify student exists and get old path) ──────
    const existingProfile = await this.prisma.studentProfile.findUnique({
      where: { studentId },
      select: { encryptedImagePath: true },
    });

    if (existingProfile === null) {
      throw new NotFoundException(
        `Student profile not found for studentId=${studentId}`,
      );
    }

    if (existingProfile.encryptedImagePath !== null) {
      throw new ConflictException(
        'Biometric data already exists for this student. Delete the existing data before re-registering.',
      );
    }

    const previousEncryptedPath = existingProfile.encryptedImagePath;

    // ── 3. Call AI service — liveness + embedding extraction ──────────────────
    let rawEmbedding: number[];
    let livenessScore: number;

    try {
      const aiResult = await this.aiClient.verifyFace({
        imageBuffer: fileBuffer,
      });

      // ── Hard Check: Reject registration if mask is detected ─────────────
      const registerThreshold = this.configService.get<number>(
        'maskDetection.registerThreshold',
        0.8,
      );
      if (aiResult.maskScore >= registerThreshold) {
        this.logger.warn(
          `Biometric registration rejected for student ${studentId}: mask_score=${aiResult.maskScore} >= threshold=${registerThreshold}`,
        );
        throw new MaskDetectedException(aiResult.maskScore);
      }

      // ── Hard Check: Reject registration if sunglasses are detected ──────
      if (aiResult.sunglassesScore >= 0.65) {
        this.logger.warn(
          `Biometric registration rejected for student ${studentId}: sunglasses_score=${aiResult.sunglassesScore} >= 0.65`,
        );
        throw new SunglassesDetectedException(aiResult.sunglassesScore);
      }

      rawEmbedding = aiResult.embedding;
      livenessScore = aiResult.realScore;
    } catch (err) {
      if (err instanceof NoFaceDetectedException) {
        throw new HttpException(
          {
            message: 'No face detected in the submitted image',
            errorCode: 'NO_FACE_DETECTED',
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      if (err instanceof MultipleFacesDetectedException) {
        throw new HttpException(
          {
            message:
              'Multiple faces detected — exactly 1 face required for registration',
            errorCode: 'MULTIPLE_FACES_DETECTED',
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      if (err instanceof LivenessFailedException) {
        throw new HttpException(
          {
            message: 'Liveness verification failed — spoof attempt detected',
            errorCode: 'LIVENESS_FAILED',
          },
          HttpStatus.FORBIDDEN,
        );
      }
      if (err instanceof AiServiceUnavailableException) {
        throw new InternalServerErrorException(
          'AI processing service temporarily unavailable — please retry',
        );
      }
      throw err;
    }

    // ── 4. Encrypt image and write to filesystem ───────────────────────────────
    let newEncryptedPath: string;
    try {
      newEncryptedPath = await this.storage.encryptAndSave(
        studentId,
        fileBuffer,
      );
    } finally {
      // Zero the plaintext buffer regardless of success or failure.
      fileBuffer.fill(0);
    }

    // ── 5. Persist transformed embedding + image metadata (atomic DB update) ──
    const now = new Date();
    try {
      await this.faceRecognition.registerStudentFace(studentId, rawEmbedding, {
        encryptedImagePath: newEncryptedPath,
        imageMimeType: mimeType,
        imageSizeBytes: fileBuffer.length, // length before zeroization (value preserved)
        matrixVersion: CURRENT_MATRIX_VERSION,
      });
    } catch (dbErr) {
      // Rollback: remove newly written encrypted file from disk.
      this.logger.error(
        `DB update failed for student ${studentId} — deleting encrypted file ${newEncryptedPath}`,
        (dbErr as Error).stack,
      );
      await this.storage.deleteFile(newEncryptedPath);
      throw new InternalServerErrorException(
        'Biometric registration failed — database error. Please retry.',
      );
    }

    // ── 6. Write audit log ────────────────────────────────────────────────────
    await this.prisma.auditLog.create({
      data: {
        actorId: studentId,
        actionType: 'BIOMETRIC_REGISTER',
        status: 'success',
        payloadDetails: {
          matrixVersion: CURRENT_MATRIX_VERSION,
          mimeType,
          livenessScore,
        },
      },
    });

    // ── 7. Delete old encrypted file (best-effort, after successful commit) ───
    if (previousEncryptedPath && previousEncryptedPath !== newEncryptedPath) {
      void this.storage.deleteFile(previousEncryptedPath);
    }

    this.logger.log(
      `Biometric registration complete for student ${studentId} (liveness=${livenessScore.toFixed(4)})`,
    );

    return new BiometricRegisterResponseDto({
      studentId,
      registeredAt: now,
      matrixVersion: CURRENT_MATRIX_VERSION,
      livenessScore,
    });
  }

  // ── Image Retrieval ─────────────────────────────────────────────────────────

  /**
   * Retrieve and decrypt the stored reference image for a student.
   * Authorization MUST be enforced by the controller before calling this method.
   *
   * @param studentId  UUID of the student whose image is requested.
   * @returns          `{ buffer, mimeType }` for streaming to client.
   */
  async getDecryptedImage(
    studentId: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { studentId },
      select: { encryptedImagePath: true, imageMimeType: true },
    });

    if (!profile || !profile.encryptedImagePath) {
      throw new NotFoundException(
        `No registered biometric image found for studentId=${studentId}`,
      );
    }

    const buffer = await this.storage.decryptFile(profile.encryptedImagePath);
    const mimeType = profile.imageMimeType ?? 'image/jpeg';

    return { buffer, mimeType };
  }

  // ── Deletion ─────────────────────────────────────────────────────────────────

  /**
   * Delete a student's biometric data (encrypted image file + DB columns reset).
   * Authorization MUST be enforced by the controller before calling this method.
   *
   * @param studentId  UUID of the student whose data is deleted.
   */
  async deleteBiometricData(studentId: string): Promise<void> {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { studentId },
      select: { encryptedImagePath: true },
    });

    if (!profile) {
      throw new NotFoundException(
        `Student profile not found for studentId=${studentId}`,
      );
    }

    const encryptedPath = profile.encryptedImagePath;

    // Clear DB columns first so the record is immediately invalidated.
    await this.prisma.$executeRaw`
      UPDATE student_profile
      SET
        face_embedding       = NULL,
        encrypted_image_path = NULL,
        image_mime_type      = NULL,
        image_size_bytes     = NULL,
        updated_at           = NOW()
      WHERE student_id = ${studentId}::uuid
    `;

    // Write audit log.
    await this.prisma.auditLog.create({
      data: {
        actorId: studentId,
        actionType: 'BIOMETRIC_DELETE',
        status: 'success',
      },
    });

    // Delete encrypted file (best-effort after DB commit).
    if (encryptedPath) {
      void this.storage.deleteFile(encryptedPath);
    }

    this.logger.log(`Biometric data deleted for student ${studentId}`);
  }

  // ── Validation helpers ────────────────────────────────────────────────────────

  private validateMimeType(mimeType: string): void {
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new BadRequestException(
        `Unsupported image type: ${mimeType}. Allowed: image/jpeg, image/png, image/webp`,
      );
    }
  }

  private validateFileSize(buffer: Buffer): void {
    if (buffer.length > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(
        `File too large: ${buffer.length} bytes. Maximum allowed: ${MAX_FILE_SIZE_BYTES} bytes (5 MB)`,
      );
    }
    if (buffer.length === 0) {
      throw new BadRequestException('File is empty');
    }
  }

  /**
   * Validate file magic bytes to prevent MIME type spoofing.
   * Checks the first 4 bytes against known image signatures.
   */
  private validateMagicBytes(buffer: Buffer, mimeType: string): void {
    const isJpeg =
      buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      buffer[0] === 0x52 && // R
      buffer[1] === 0x49 && // I
      buffer[2] === 0x46 && // F
      buffer[3] === 0x46; // F  (RIFF header; full WEBP check needs bytes 8-11)

    const valid =
      (mimeType === 'image/jpeg' && isJpeg) ||
      (mimeType === 'image/png' && isPng) ||
      (mimeType === 'image/webp' && isWebp);

    if (!valid) {
      throw new BadRequestException(
        `File content does not match declared MIME type: ${mimeType}`,
      );
    }
  }
}
