import {
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import type { Request, Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { PrismaService } from '../database/prisma.service';
import { BiometricsService } from './biometrics.service';
import { BiometricRegisterResponseDto } from './dto/biometric-register-response.dto';

/**
 * BiometricsController — HTTP layer for biometric face registration.
 *
 * Routes:
 *   POST   /biometrics/register            — Student or Admin only
 *   GET    /biometrics/image/:studentId    — Self, Admin, or Enrolled Lecturer
 *   DELETE /biometrics/:studentId          — Self or Admin only
 *
 * File upload uses Multer memoryStorage so the raw image buffer is never
 * written to disk as a plaintext file before encryption.
 */
@ApiTags('Biometrics')
@ApiBearerAuth('bearer')
@Controller('biometrics')
export class BiometricsController {
  constructor(
    private readonly biometricsService: BiometricsService,
    private readonly prisma: PrismaService,
  ) {}

  // ── Registration ─────────────────────────────────────────────────────────────

  /**
   * POST /biometrics/register
   *
   * Accepts a single face image upload from an authenticated student.
   * Admins may register on behalf of a student by passing ?studentId=<UUID>.
   *
   * Content-Type: multipart/form-data
   * Field name:   file
   * Max size:     5 MB
   * Allowed types: image/jpeg, image/png, image/webp
   */
  @ApiOperation({
    summary: 'Register or update student biometric face image',
    description:
      'Uploads a portrait image (JPEG/PNG/WEBP, max 5MB). Performs anti-spoof liveness check, extracts 512-dim ArcFace embedding, encrypts the original image with AES-256-GCM, transforms the embedding with a secret orthogonal matrix, and updates the student profile.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Portrait image file (image/jpeg, image/png, image/webp; max 5MB)',
        },
      },
    },
  })
  @ApiQuery({
    name: 'studentId',
    required: false,
    description: 'Target student UUID (Admin only, allows registering on behalf of a student)',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Biometric face registration completed successfully',
    type: BiometricRegisterResponseDto,
  })
  @ApiResponse({ status: 400, description: 'No face detected, multiple faces detected, or invalid image format/size' })
  @ApiResponse({ status: 403, description: 'Liveness verification failed (spoof attempt detected) or access denied' })
  @ApiResponse({ status: 404, description: 'Student profile not found' })
  @ApiResponse({ status: 500, description: 'AI processing service unavailable or database error' })
  @Roles('student', 'admin')
  @Post('register')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB guard at Multer level
    }),
  )
  async register(
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new ForbiddenException('No file uploaded');
    }

    // Admins can register on behalf of a student via ?studentId query param.
    let targetStudentId: string = req.user!.sub;
    if (req.user!.role === 'admin') {
      const qStudentId = (req.query['studentId'] as string | undefined)?.trim();
      if (qStudentId) {
        targetStudentId = qStudentId;
      }
    }

    const mimeType = file.mimetype ?? 'application/octet-stream';

    return this.biometricsService.registerFace(
      targetStudentId,
      file.buffer,
      mimeType,
    );
  }

  // ── Image Retrieval ──────────────────────────────────────────────────────────

  /**
   * GET /biometrics/image/:studentId
   *
   * Streams the decrypted reference image for a student.
   *
   * Access control:
   *   - Student matching :studentId (self-access)
   *   - Admin (unrestricted)
   *   - Lecturer (restricted to students enrolled in their sections)
   */
  @ApiOperation({
    summary: 'Stream decrypted student biometric reference image',
    description:
      'Decrypts and streams the stored reference image for the given studentId. Accessible by the student themselves, an admin, or a lecturer teaching a class section in which the student is enrolled.',
  })
  @ApiParam({
    name: 'studentId',
    description: 'UUID of the student',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Streams the decrypted image with stored Content-Type and Cache-Control: no-store, private',
  })
  @ApiResponse({ status: 403, description: 'Access denied (e.g. lecturer not teaching student or non-owner student)' })
  @ApiResponse({ status: 404, description: 'Student profile or biometric image not found' })
  @Roles('student', 'admin', 'lecturer')
  @Get('image/:studentId')
  async getImage(
    @Req() req: Request,
    @Res() res: Response,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    await this.enforceImageAccessPolicy(req, studentId);

    const { buffer, mimeType } =
      await this.biometricsService.getDecryptedImage(studentId);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  }

  // ── Deletion ─────────────────────────────────────────────────────────────────

  /**
   * DELETE /biometrics/:studentId
   *
   * Deletes a student's biometric data (encrypted file + DB columns).
   *
   * Access control:
   *   - Student matching :studentId (self-deletion)
   *   - Admin (unrestricted)
   */
  @ApiOperation({
    summary: 'Delete student biometric data',
    description:
      'Clears student_profile face embedding vector and metadata in DB, logs audit trail, and deletes the AES-256-GCM encrypted file from disk.',
  })
  @ApiParam({
    name: 'studentId',
    description: 'UUID of the student',
    type: String,
  })
  @ApiResponse({ status: 204, description: 'Biometric data deleted successfully' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Student profile not found' })
  @Roles('student', 'admin')
  @Delete(':studentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Req() req: Request,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    this.enforceOwnerOrAdminPolicy(req, studentId);
    await this.biometricsService.deleteBiometricData(studentId);
  }


  // ── Access policy helpers ────────────────────────────────────────────────────

  /**
   * Enforce ownership or admin access for image retrieval.
   * Lecturer access is restricted to students enrolled in sections they teach.
   */
  private async enforceImageAccessPolicy(
    req: Request,
    studentId: string,
  ): Promise<void> {
    const { sub: actorId, role } = req.user!;

    if (role === 'admin') return; // admins: unrestricted
    if (role === 'student' && actorId === studentId) return; // self-access
    if (role === 'student' && actorId !== studentId) {
      throw new ForbiddenException('Access denied');
    }

    // Lecturer: check enrollment in any section taught by this lecturer.
    if (role === 'lecturer') {
      const enrollment = await this.prisma.enrollment.findFirst({
        where: {
          studentId,
          section: {
            lecturerId: actorId,
          },
        },
        select: { enrollmentId: true },
      });

      if (!enrollment) {
        throw new ForbiddenException(
          'Access denied: student is not enrolled in any of your sections',
        );
      }
      return;
    }

    throw new ForbiddenException('Access denied');
  }

  /** Enforce that the actor is the student themselves or an admin. */
  private enforceOwnerOrAdminPolicy(req: Request, studentId: string): void {
    const { sub: actorId, role } = req.user!;
    if (role === 'admin') return;
    if (role === 'student' && actorId === studentId) return;
    throw new ForbiddenException('Access denied');
  }
}
