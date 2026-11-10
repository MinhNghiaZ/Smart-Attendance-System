import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AiServiceUnavailableException,
  LivenessFailedException,
  MaskDetectedException,
  SunglassesDetectedException,
  MultipleFacesDetectedException,
  NoFaceDetectedException,
} from '../ai-client/exceptions/ai-client.exceptions';
import { BiometricsService } from './biometrics.service';

describe('BiometricsService', () => {
  let service: BiometricsService;
  let mockPrisma: any;
  let mockAiClient: any;
  let mockFaceRecognition: any;
  let mockStorage: any;
  let mockConfigService: any;

  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';

  // Valid magic-byte buffers
  const createJpegBuffer = (size = 64) => {
    const buf = Buffer.alloc(size, 0x11);
    buf[0] = 0xff;
    buf[1] = 0xd8;
    buf[2] = 0xff;
    return buf;
  };

  const createPngBuffer = (size = 64) => {
    const buf = Buffer.alloc(size, 0x11);
    buf[0] = 0x89;
    buf[1] = 0x50;
    buf[2] = 0x4e;
    buf[3] = 0x47;
    return buf;
  };

  const createWebpBuffer = (size = 64) => {
    const buf = Buffer.alloc(size, 0x11);
    buf[0] = 0x52; // R
    buf[1] = 0x49; // I
    buf[2] = 0x46; // F
    buf[3] = 0x46; // F
    return buf;
  };

  beforeEach(() => {
    mockPrisma = {
      studentProfile: {
        findUnique: jest.fn(),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
    };

    mockAiClient = {
      verifyFace: jest.fn().mockResolvedValue({
        embedding: Array(512).fill(0.05),
        realScore: 0.985,
        maskScore: 0.02,
      }),
    };

    mockConfigService = {
      get: jest.fn().mockImplementation((key: string, defaultVal?: any) => {
        if (key === 'maskDetection.registerThreshold') return 0.8;
        return defaultVal;
      }),
    };

    mockFaceRecognition = {
      registerStudentFace: jest.fn().mockResolvedValue(undefined),
    };

    mockStorage = {
      encryptAndSave: jest.fn().mockResolvedValue('/encrypted/student1.enc'),
      decryptFile: jest.fn().mockResolvedValue(createJpegBuffer(32)),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };

    service = new BiometricsService(
      mockPrisma,
      mockAiClient,
      mockFaceRecognition,
      mockStorage,
      mockConfigService,
    );
  });

  describe('registerFace — input validation & magic bytes', () => {
    it('should reject unsupported MIME types (e.g. image/gif, application/pdf)', async () => {
      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/gif'),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'application/pdf'),
      ).rejects.toThrow(/Unsupported image type/);
    });

    it('should reject empty 0-byte buffer', async () => {
      await expect(
        service.registerFace(STUDENT_ID, Buffer.alloc(0), 'image/jpeg'),
      ).rejects.toThrow('File is empty');
    });

    it('should reject file larger than 5 MB (5,242,880 bytes)', async () => {
      const oversized = createJpegBuffer(5 * 1024 * 1024 + 1);
      await expect(
        service.registerFace(STUDENT_ID, oversized, 'image/jpeg'),
      ).rejects.toThrow(/File too large/);
    });

    it('should reject spoofed magic bytes when content does not match declared MIME type', async () => {
      // Declared JPEG, actual PNG bytes
      await expect(
        service.registerFace(STUDENT_ID, createPngBuffer(), 'image/jpeg'),
      ).rejects.toThrow(/File content does not match declared MIME type/);

      // Declared PNG, actual JPEG bytes
      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/png'),
      ).rejects.toThrow(BadRequestException);

      // Declared WebP, actual random bytes
      await expect(
        service.registerFace(STUDENT_ID, Buffer.alloc(32, 0x00), 'image/webp'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept valid JPEG, PNG, and WebP buffers and zeroize plaintext buffer after encryption', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });

      const jpegBuf = createJpegBuffer(128);
      const resJpeg = await service.registerFace(
        STUDENT_ID,
        jpegBuf,
        'image/jpeg',
      );
      expect(resJpeg.success).toBe(true);
      expect(resJpeg.data.studentId).toBe(STUDENT_ID);
      expect(resJpeg.data.livenessScore).toBeCloseTo(0.985);
      // Plaintext buffer must be zeroized in memory
      expect(jpegBuf.every((b) => b === 0)).toBe(true);

      const pngBuf = createPngBuffer(128);
      await expect(
        service.registerFace(STUDENT_ID, pngBuf, 'image/png'),
      ).resolves.toBeDefined();

      const webpBuf = createWebpBuffer(128);
      await expect(
        service.registerFace(STUDENT_ID, webpBuf, 'image/webp'),
      ).resolves.toBeDefined();
    });
  });

  describe('registerFace — profile & AI service error codes', () => {
    it('should throw NotFoundException (404) when studentProfile does not exist', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/jpeg'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException (409) when biometric data already exists for the student', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: '/encrypted/existing.enc',
      });

      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/jpeg'),
      ).rejects.toThrow(ConflictException);
    });

    it('should map NoFaceDetectedException to 400 NO_FACE_DETECTED', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      mockAiClient.verifyFace.mockRejectedValue(new NoFaceDetectedException());

      try {
        await service.registerFace(
          STUDENT_ID,
          createJpegBuffer(),
          'image/jpeg',
        );
        fail('Expected HttpException');
      } catch (err) {
        expect(err).toBeInstanceOf(HttpException);
        const httpErr = err as HttpException;
        expect(httpErr.getStatus()).toBe(HttpStatus.BAD_REQUEST);
        expect(httpErr.getResponse()).toEqual(
          expect.objectContaining({ errorCode: 'NO_FACE_DETECTED' }),
        );
      }
    });

    it('should map MultipleFacesDetectedException to 400 MULTIPLE_FACES_DETECTED', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      mockAiClient.verifyFace.mockRejectedValue(
        new MultipleFacesDetectedException(2),
      );

      try {
        await service.registerFace(
          STUDENT_ID,
          createJpegBuffer(),
          'image/jpeg',
        );
        fail('Expected HttpException');
      } catch (err) {
        const httpErr = err as HttpException;
        expect(httpErr.getStatus()).toBe(HttpStatus.BAD_REQUEST);
        expect(httpErr.getResponse()).toEqual(
          expect.objectContaining({ errorCode: 'MULTIPLE_FACES_DETECTED' }),
        );
      }
    });

    it('should map LivenessFailedException to 403 LIVENESS_FAILED', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      mockAiClient.verifyFace.mockRejectedValue(
        new LivenessFailedException(0.15),
      );

      try {
        await service.registerFace(
          STUDENT_ID,
          createJpegBuffer(),
          'image/jpeg',
        );
        fail('Expected HttpException');
      } catch (err) {
        const httpErr = err as HttpException;
        expect(httpErr.getStatus()).toBe(HttpStatus.FORBIDDEN);
        expect(httpErr.getResponse()).toEqual(
          expect.objectContaining({ errorCode: 'LIVENESS_FAILED' }),
        );
      }
    });

    it('should reject registration if sunglasses are detected (sunglassesScore >= 0.65)', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      mockAiClient.verifyFace.mockResolvedValue({
        embedding: Array(512).fill(0.05),
        realScore: 0.985,
        maskScore: 0.02,
        sunglassesScore: 0.88,
      });

      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/jpeg'),
      ).rejects.toThrow(SunglassesDetectedException);
    });

    it('should reject registration if mask is detected (maskScore >= registerThreshold)', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      mockAiClient.verifyFace.mockResolvedValue({
        embedding: Array(512).fill(0.05),
        realScore: 0.985,
        maskScore: 0.85,
      });

      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/jpeg'),
      ).rejects.toThrow(MaskDetectedException);
    });

    it('should map AiServiceUnavailableException to 500 InternalServerErrorException', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      mockAiClient.verifyFace.mockRejectedValue(
        new AiServiceUnavailableException('Connection refused'),
      );

      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/jpeg'),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('should rollback encrypted file on disk if database update fails', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      mockFaceRecognition.registerStudentFace.mockRejectedValue(
        new Error('PG connection error'),
      );

      await expect(
        service.registerFace(STUDENT_ID, createJpegBuffer(), 'image/jpeg'),
      ).rejects.toThrow(InternalServerErrorException);

      expect(mockStorage.deleteFile).toHaveBeenCalledWith(
        '/encrypted/student1.enc',
      );
    });
  });

  describe('getDecryptedImage & deleteBiometricData', () => {
    it('should return decrypted buffer and mimeType when profile exists', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: '/encrypted/student1.enc',
        imageMimeType: 'image/png',
      });

      const res = await service.getDecryptedImage(STUDENT_ID);
      expect(res.mimeType).toBe('image/png');
      expect(Buffer.isBuffer(res.buffer)).toBe(true);
    });

    it('should throw NotFoundException when getDecryptedImage has no profile or path', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue(null);
      await expect(service.getDecryptedImage(STUDENT_ID)).rejects.toThrow(
        NotFoundException,
      );

      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: null,
      });
      await expect(service.getDecryptedImage(STUDENT_ID)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should clear DB columns, write audit log, and delete encrypted file on deleteBiometricData', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue({
        encryptedImagePath: '/encrypted/student1.enc',
      });

      await service.deleteBiometricData(STUDENT_ID);

      expect(mockPrisma.$executeRaw).toHaveBeenCalled();
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: STUDENT_ID,
            actionType: 'BIOMETRIC_DELETE',
          }),
        }),
      );
      expect(mockStorage.deleteFile).toHaveBeenCalledWith(
        '/encrypted/student1.enc',
      );
    });

    it('should throw NotFoundException on deleteBiometricData when profile is missing', async () => {
      mockPrisma.studentProfile.findUnique.mockResolvedValue(null);
      await expect(service.deleteBiometricData(STUDENT_ID)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
