import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AttendanceProcessor } from './attendance.processor';
import { PrismaService } from '../database/prisma.service';
import { NetworkService } from '../network/network.service';
import { GeofencingService } from '../geofencing/geofencing.service';
import { AiServiceClient } from '../ai-client/ai-client.service';
import { FaceRecognitionService } from '../face-recognition/face-recognition.service';
import { AttendanceStorageService } from './services/attendance-storage.service';
import { BiometricStorageService } from '../biometrics/services/biometric-storage.service';
import { Job } from 'bullmq';
import { ATTENDANCE_SUBMIT_JOB_NAME } from './constants/attendance-queue.constants';
import {
  AiServiceUnavailableException,
  MaskDetectedException,
  FaceTooCloseException,
  FaceNotFrontalException,
} from '../ai-client/exceptions/ai-client.exceptions';
import { AttendanceStatus } from '../generated/prisma/enums';

describe('AttendanceProcessor', () => {
  let processor: AttendanceProcessor;
  let prismaService: any;
  let networkService: any;
  let geofencingService: any;
  let aiClient: any;
  let faceRecognition: any;
  let attendanceStorage: any;
  let biometricStorage: any;
  let configService: any;

  it('returns the same verification snapshot without location distance', async () => {
    const summary = {
      passedSteps: 1,
      totalSteps: 3,
      layers: { network: 'passed', gps: 'warning', face: 'failed' },
      faceStatus: 'failed',
      faceSimilarity: 0.2,
      gpsReason: 'OUT_OF_RANGE',
      gpsDistanceMetres: 99,
      failureReason: 'LOW_SIMILARITY',
    };
    jest
      .spyOn(processor as any, 'processSubmission')
      .mockImplementation(async (...args: any[]) => {
        args[1](summary);
        return {
          attendanceId: 'a1',
          status: 'pending',
          failureReason: 'LOW_SIMILARITY',
        };
      });
    const result = await processor.process({} as any);
    expect(result).toMatchObject({
      verificationSummary: {
        passedSteps: 1,
        totalSteps: 3,
        gpsReason: 'OUT_OF_RANGE',
        layers: summary.layers,
      },
    });
    expect(result.verificationSummary).not.toHaveProperty('gpsDistanceMetres');
  });

  beforeEach(async () => {
    // Mock the dependencies
    prismaService = {
      classSession: { findUnique: jest.fn() },
      enrollment: { findFirst: jest.fn() },
      attendance: {
        upsert: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ face_embedding: 'vec' }]),
      $executeRaw: jest.fn().mockResolvedValue(1),
    } as any;

    networkService = {
      isIpAllowed: jest.fn(),
    } as any;

    geofencingService = {
      isStudentInRoomRange: jest.fn(),
    } as any;

    aiClient = {
      verifyFace: jest.fn(),
    } as any;

    faceRecognition = {
      verifyStudentFace: jest.fn(),
      registerStudentFace: jest.fn(),
    } as any;

    attendanceStorage = {
      saveAttendancePhoto: jest
        .fn()
        .mockResolvedValue(
          'storage/attendance/CS101/2026-08-17/student-1_att-1.enc',
        ),
      decryptAttendancePhoto: jest.fn(),
      deleteAttendancePhoto: jest.fn(),
    } as any;

    biometricStorage = {
      encryptAndSave: jest
        .fn()
        .mockResolvedValue('storage/biometrics/student-1.enc'),
      deleteFile: jest.fn(),
    } as any;

    configService = {
      get: jest.fn((key: string, fallback: unknown) => {
        if (key === 'maskDetection.checkInThreshold') return 0.95;
        return fallback;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceProcessor,
        { provide: PrismaService, useValue: prismaService },
        { provide: NetworkService, useValue: networkService },
        { provide: GeofencingService, useValue: geofencingService },
        { provide: AiServiceClient, useValue: aiClient },
        { provide: FaceRecognitionService, useValue: faceRecognition },
        { provide: AttendanceStorageService, useValue: attendanceStorage },
        { provide: BiometricStorageService, useValue: biometricStorage },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    processor = module.get<AttendanceProcessor>(AttendanceProcessor);
  });

  const mockJob = (data: any) =>
    ({
      id: '1',
      name: ATTENDANCE_SUBMIT_JOB_NAME,
      data,
    }) as unknown as Job;

  const defaultJobData = {
    studentId: 'student-1',
    sessionId: 'session-1',
    submittedBy: 'student-1',
    note: '',
    checkInMethod: 'auto',
    ipAddress: '192.168.1.1',
    gpsLat: 10.0,
    gpsLng: 106.0,
    imageBase64: 'base64str',
  };

  const defaultSessionData = {
    sessionId: 'session-1',
    sessionDate: new Date('2026-08-17'),
    networkValidationEnabled: true,
    gpsValidationEnabled: true,
    faceValidationEnabled: true,
    schedule: {
      sectionId: 'section-1',
      roomId: 'room-1',
      section: {
        subject: {
          code: 'CS101',
        },
      },
    },
  };

  it('should be defined', () => {
    expect(processor).toBeDefined();
  });

  describe('process', () => {
    beforeEach(() => {
      prismaService.classSession.findUnique.mockResolvedValue(
        defaultSessionData as any,
      );
      prismaService.enrollment.findFirst.mockResolvedValue({
        enrollmentId: 'enroll-1',
        student: { username: 'SV2021001' },
      } as any);
      // Default: no existing attendance record (fresh check-in)
      prismaService.attendance.findUnique.mockResolvedValue(null);
      prismaService.attendance.upsert.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.pending,
      } as any);
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.absent,
      } as any);
    });

    it('should return LOCKED_BY_MANUAL when existing record has checkInMethod === MANUAL', async () => {
      prismaService.attendance.findUnique.mockResolvedValue({
        attendanceId: 'att-1',
        checkInMethod: 'MANUAL',
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('LOCKED_BY_MANUAL');
      expect(result.attendanceId).toBe('att-1');
      // upsert must NOT have been called — record must remain unchanged
      expect(prismaService.attendance.upsert).not.toHaveBeenCalled();
    });

    it('should skip overwrite and preserve status when existing record is already present', async () => {
      prismaService.attendance.findUnique.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.present);
      expect(result.attendanceId).toBe('att-1');
      expect(prismaService.attendance.upsert).not.toHaveBeenCalled();
    });

    it('should return SESSION_CANCELLED when session is cancelled', async () => {
      prismaService.classSession.findUnique.mockResolvedValue({
        ...defaultSessionData,
        sessionStatus: 'cancelled',
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('SESSION_CANCELLED');
      expect(prismaService.attendance.upsert).not.toHaveBeenCalled();
    });

    it('should return SESSION_COMPLETED when session is completed', async () => {
      prismaService.classSession.findUnique.mockResolvedValue({
        ...defaultSessionData,
        sessionStatus: 'completed',
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('SESSION_COMPLETED');
      expect(prismaService.attendance.upsert).not.toHaveBeenCalled();
    });

    it('should fail Layer 1 if IP is not allowed', async () => {
      networkService.isIpAllowed.mockResolvedValue(false);

      const result = await processor.process(mockJob(defaultJobData));

      expect(networkService.isIpAllowed).toHaveBeenCalledWith('192.168.1.1');
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.pending,
            note: expect.stringContaining('IP_NOT_ALLOWED'),
          }),
        }),
      );
      expect(result.failureReason).toBe('IP_NOT_ALLOWED');
    });

    it('should fail if GPS is out of range AND Face fails', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: false,
        distanceMetres: 100,
        allowedRadiusMetres: 50,
        failureReason: 'OUT_OF_RANGE',
      });
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        maskScore: 0.1,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: false,
        failureReason: 'LOW_SIMILARITY',
        similarity: 0.4,
      });

      const result = await processor.process(mockJob(defaultJobData));

      expect(geofencingService.isStudentInRoomRange).toHaveBeenCalled();
      expect(result.failureReason).toBe('LOW_SIMILARITY');
      expect(result.verificationSummary).toMatchObject({
        passedSteps: 1,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'warning', face: 'failed' },
        gpsReason: 'OUT_OF_RANGE',
      });
      expect(result.verificationSummary).not.toHaveProperty(
        'gpsDistanceMetres',
      );
    });

    it('should throw AiServiceUnavailableException for 5xx errors (retryable)', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockRejectedValue(
        new AiServiceUnavailableException(new Error('500')),
      );

      await expect(processor.process(mockJob(defaultJobData))).rejects.toThrow(
        AiServiceUnavailableException,
      );
    });

    it('should fail Layer 3 if Face validation fails with generic error (hard fail)', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockRejectedValue(new Error('Some API error'));

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('Error');
      expect(attendanceStorage.saveAttendancePhoto).toHaveBeenCalledWith(
        'CS101',
        defaultSessionData.sessionDate,
        'SV2021001',
        'att-1',
        expect.any(Buffer),
      );
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: AttendanceStatus.pending }),
        }),
      );
    });

    it.each([
      ['FACE_NOT_FRONTAL', new FaceNotFrontalException()],
      ['FACE_TOO_CLOSE', new FaceTooCloseException()],
    ] as const)('returns %s and keeps the check-in pending for retry', async (reason, error) => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockRejectedValue(error);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe(reason);
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.pending,
            note: expect.stringContaining(reason),
          }),
        }),
      );
    });


    it('should fail Layer 3a with MASK_DETECTED if AI service rejects with MaskDetectedException', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockRejectedValue(new MaskDetectedException(0.92));

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('MASK_DETECTED');
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.pending,
            note: expect.stringContaining('MASK_DETECTED'),
          }),
        }),
      );
    });

    it('should fail Layer 3b if face similarity is too low', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: false,
        failureReason: 'LOW_SIMILARITY',
        similarity: 0.5,
      });

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('LOW_SIMILARITY');
      expect(attendanceStorage.saveAttendancePhoto).toHaveBeenCalled();
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: AttendanceStatus.pending }),
        }),
      );
    });

    it('should set failureReason to MASK_DETECTED when face mismatch occurs and maskScore >= checkInThreshold', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        maskScore: 0.95,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: false,
        failureReason: 'FACE_RECOGNITION_BELOW_THRESHOLD',
        similarity: 0.4,
      });

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('MASK_DETECTED');
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.pending,
            note: expect.stringContaining('MASK_DETECTED'),
          }),
        }),
      );
    });

    it('should preserve face mismatch reason just below the mask threshold', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        maskScore: 0.9499,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: false,
        failureReason: 'FACE_RECOGNITION_BELOW_THRESHOLD',
        similarity: 0.4,
      });

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.failureReason).toBe('FACE_RECOGNITION_BELOW_THRESHOLD');
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.pending,
            note: expect.stringContaining('FACE_RECOGNITION_BELOW_THRESHOLD'),
          }),
        }),
      );
    });

    it('should mark as present if face matches even when maskScore is elevated (soft check)', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        maskScore: 0.98,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.92,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.present);
      expect(result.failureReason).toBeUndefined();
      // A successful retry must clear any failure note from the previous attempt.
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ note: null }),
        }),
      );
    });

    it('should auto-register face and mark PRESENT when student has no faceEmbedding in DB and IP passes', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      // Mock student profile has NO face_embedding
      prismaService.$queryRaw.mockResolvedValueOnce([]);
      aiClient.verifyFace.mockResolvedValue({
        embedding: new Array(512).fill(0.1),
        realScore: 0.98,
        maskScore: 0.05,
        isReal: true,
      } as any);
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.present);
      expect(biometricStorage.encryptAndSave).toHaveBeenCalledWith(
        'student-1',
        expect.any(Buffer),
      );
      expect(faceRecognition.registerStudentFace).toHaveBeenCalledWith(
        'student-1',
        expect.any(Array),
        expect.objectContaining({
          matrixVersion: 1,
        }),
      );
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            note: expect.stringContaining('FIRST_TIME_AUTO_REGISTER'),
            verificationSummary: expect.objectContaining({
              passedSteps: 3,
              totalSteps: 3,
              faceStatus: 'auto_registered',
              faceSimilarity: null,
              gpsDistanceMetres: 10,
            }),
          }),
        }),
      );
    });

    it('should mark PRESENT with soft warning note when IP and Face pass but GPS is out of range', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: false,
        distanceMetres: 120,
        allowedRadiusMetres: 50,
        failureReason: 'OUT_OF_RANGE',
      });
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        maskScore: 0.1,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.92,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.present);
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            note: expect.stringContaining('OUT_OF_RANGE'),
            verificationSummary: expect.objectContaining({
              passedSteps: 2,
              totalSteps: 3,
              layers: { network: 'passed', gps: 'warning', face: 'passed' },
              faceStatus: 'matched',
              faceSimilarity: 0.92,
              gpsReason: 'OUT_OF_RANGE',
              gpsDistanceMetres: 120,
            }),
          }),
        }),
      );
    });

    it('should mark PRESENT with soft warning note when IP and Face pass but GPS coordinates are missing', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        maskScore: 0.1,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.92,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const jobWithoutGps = mockJob({
        ...defaultJobData,
        gpsLat: undefined,
        gpsLng: undefined,
      });

      const result = await processor.process(jobWithoutGps);

      expect(result.status).toBe(AttendanceStatus.present);
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            note: expect.stringContaining('GPS_MISSING'),
          }),
        }),
      );
    });

    it('should mark as present and save photo if all layers pass', async () => {
      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.99,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.present);
      expect(attendanceStorage.saveAttendancePhoto).toHaveBeenCalledWith(
        'CS101',
        defaultSessionData.sessionDate,
        'SV2021001',
        'att-1',
        expect.any(Buffer),
      );
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.present,
            verificationSummary: expect.objectContaining({
              passedSteps: 3,
              totalSteps: 3,
              faceStatus: 'matched',
              faceSimilarity: 0.99,
            }),
          }),
        }),
      );
    });

    it('should mark as present when within grace period (+15m)', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const pastMinutes = (currentMinutes - 5 + 24 * 60) % (24 * 60);
      const startTime = new Date(
        Date.UTC(1970, 0, 1, Math.floor(pastMinutes / 60), pastMinutes % 60),
      );

      prismaService.classSession.findUnique.mockResolvedValue({
        ...defaultSessionData,
        schedule: { ...defaultSessionData.schedule, startTime },
      } as any);

      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.99,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.present);
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.present,
            verificationSummary: expect.objectContaining({
              passedSteps: 3,
              totalSteps: 3,
              faceStatus: 'matched',
              faceSimilarity: 0.99,
            }),
          }),
        }),
      );
    });

    it('should mark as late when between +16m and +30m', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const pastMinutes = (currentMinutes - 20 + 24 * 60) % (24 * 60);
      const startTime = new Date(
        Date.UTC(1970, 0, 1, Math.floor(pastMinutes / 60), pastMinutes % 60),
      );

      prismaService.classSession.findUnique.mockResolvedValue({
        ...defaultSessionData,
        schedule: { ...defaultSessionData.schedule, startTime },
      } as any);

      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.99,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.late,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.late);
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.late,
            note: expect.stringContaining('[AUTO] LATE (+20m)'),
          }),
        }),
      );
    });

    it('should mark as present when check-in is at +20m if session has custom gracePeriodMinutes = 25', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const pastMinutes = (currentMinutes - 20 + 24 * 60) % (24 * 60);
      const startTime = new Date(
        Date.UTC(1970, 0, 1, Math.floor(pastMinutes / 60), pastMinutes % 60),
      );

      prismaService.classSession.findUnique.mockResolvedValue({
        ...defaultSessionData,
        gracePeriodMinutes: 25,
        maxLateMinutes: 50,
        schedule: { ...defaultSessionData.schedule, startTime },
      } as any);

      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.99,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.present,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.present);
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.present,
          }),
        }),
      );
    });

    it('should mark as absent when diff exceeds max late minutes (+30m)', async () => {
      const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
      const pastMinutes = (currentMinutes - 35 + 24 * 60) % (24 * 60);
      const startTime = new Date(
        Date.UTC(1970, 0, 1, Math.floor(pastMinutes / 60), pastMinutes % 60),
      );

      prismaService.classSession.findUnique.mockResolvedValue({
        ...defaultSessionData,
        schedule: { ...defaultSessionData.schedule, startTime },
      } as any);

      networkService.isIpAllowed.mockResolvedValue(true);
      geofencingService.isStudentInRoomRange.mockResolvedValue({
        isWithinRange: true,
        distanceMetres: 10,
      } as any);
      aiClient.verifyFace.mockResolvedValue({
        embedding: [0.1],
        realScore: 0.99,
        isReal: true,
      } as any);
      faceRecognition.verifyStudentFace.mockResolvedValue({
        isMatch: true,
        similarity: 0.99,
      });
      prismaService.attendance.update.mockResolvedValue({
        attendanceId: 'att-1',
        status: AttendanceStatus.absent,
      } as any);

      const result = await processor.process(mockJob(defaultJobData));

      expect(result.status).toBe(AttendanceStatus.absent);
      expect(prismaService.attendance.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: AttendanceStatus.absent,
            note: expect.stringContaining('[AUTO] LATE_EXCEEDED'),
          }),
        }),
      );
    });
  });
});
