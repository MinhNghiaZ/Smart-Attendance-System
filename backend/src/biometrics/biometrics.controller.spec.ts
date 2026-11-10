import { ForbiddenException } from '@nestjs/common';
import { BiometricsController } from './biometrics.controller';

describe('BiometricsController', () => {
  let controller: BiometricsController;
  let mockBiometricsService: any;
  let mockPrisma: any;

  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';
  const OTHER_STUDENT_ID = '01950000-0000-7000-8000-000000000002';
  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const ADMIN_ID = '01950000-0000-7000-8000-000000000099';

  beforeEach(() => {
    mockBiometricsService = {
      registerFace: jest.fn().mockResolvedValue({ studentId: STUDENT_ID }),
      getDecryptedImage: jest.fn().mockResolvedValue({
        buffer: Buffer.from([1, 2, 3]),
        mimeType: 'image/jpeg',
      }),
      deleteBiometricData: jest.fn().mockResolvedValue(undefined),
    };

    mockPrisma = {
      enrollment: {
        findFirst: jest.fn(),
      },
    };

    controller = new BiometricsController(mockBiometricsService, mockPrisma);
  });

  describe('POST /biometrics/register', () => {
    it('should throw ForbiddenException if no file is uploaded', async () => {
      const req = {
        user: { sub: STUDENT_ID, role: 'student' },
        query: {},
      } as any;
      await expect(controller.register(req, undefined as any)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should register for self when role is student (ignoring query studentId)', async () => {
      const req = {
        user: { sub: STUDENT_ID, role: 'student' },
        query: { studentId: OTHER_STUDENT_ID },
      } as any;
      const file = {
        buffer: Buffer.from([1, 2, 3]),
        mimetype: 'image/jpeg',
      } as Express.Multer.File;

      await controller.register(req, file);
      expect(mockBiometricsService.registerFace).toHaveBeenCalledWith(
        STUDENT_ID,
        file.buffer,
        'image/jpeg',
      );
    });

    it('should allow admin to register on behalf of a target student via ?studentId', async () => {
      const req = {
        user: { sub: ADMIN_ID, role: 'admin' },
        query: { studentId: OTHER_STUDENT_ID },
      } as any;
      const file = {
        buffer: Buffer.from([1, 2, 3]),
        mimetype: 'image/png',
      } as Express.Multer.File;

      await controller.register(req, file);
      expect(mockBiometricsService.registerFace).toHaveBeenCalledWith(
        OTHER_STUDENT_ID,
        file.buffer,
        'image/png',
      );
    });
  });

  describe('GET /biometrics/image/:studentId & DELETE /biometrics/:studentId access policy', () => {
    const createMockRes = () => ({
      setHeader: jest.fn(),
      end: jest.fn(),
    });

    it('should allow student to access their own image and block accessing another student image (IDOR guard)', async () => {
      const selfReq = { user: { sub: STUDENT_ID, role: 'student' } } as any;
      const res = createMockRes() as any;

      await controller.getImage(selfReq, res, STUDENT_ID);
      expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'image/jpeg');
      expect(res.end).toHaveBeenCalled();

      // Attempt IDOR on another student
      await expect(
        controller.getImage(selfReq, res, OTHER_STUDENT_ID),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow lecturer only if student is enrolled in their section', async () => {
      const lecReq = { user: { sub: LECTURER_ID, role: 'lecturer' } } as any;
      const res = createMockRes() as any;

      mockPrisma.enrollment.findFirst.mockResolvedValueOnce({
        enrollmentId: 'enr-1',
      });
      await controller.getImage(lecReq, res, STUDENT_ID);
      expect(mockBiometricsService.getDecryptedImage).toHaveBeenCalledWith(
        STUDENT_ID,
      );

      // Not enrolled in lecturer's section
      mockPrisma.enrollment.findFirst.mockResolvedValueOnce(null);
      await expect(
        controller.getImage(lecReq, res, OTHER_STUDENT_ID),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow admin unrestricted access to getImage and delete', async () => {
      const adminReq = { user: { sub: ADMIN_ID, role: 'admin' } } as any;
      const res = createMockRes() as any;

      await controller.getImage(adminReq, res, STUDENT_ID);
      await controller.delete(adminReq, STUDENT_ID);
      expect(mockBiometricsService.deleteBiometricData).toHaveBeenCalledWith(
        STUDENT_ID,
      );
    });
  });
});
