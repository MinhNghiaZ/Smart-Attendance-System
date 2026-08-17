import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { FaceMatchResultDto } from './dto/face-match-result.dto';
import { FaceRecognitionService } from './face-recognition.service';
import { OrthogonalTransformService } from '../common/crypto/orthogonal-transform.service';
import { formatVectorForPg, parsePgVector } from './utils/vector.utils';

// ── Helper: build a predictable 512-dim unit vector ─────────────────────────

function makeEmbedding(seed = 0): number[] {
  const arr = Array.from({ length: 512 }, (_, i) => Math.sin(i + seed));
  const norm = Math.sqrt(arr.reduce((s, v) => s + v * v, 0));
  return arr.map((v) => v / norm);
}

const STUDENT_ID = 'aaaaaaaa-0000-7000-8000-000000000001';
const MOCK_DISTANCE = 0.08; // cosine distance → similarity = 0.92 (above 0.85)
const MOCK_DISTANCE_TOO_FAR = 0.2; // similarity = 0.80 (below 0.85)

// ── vector.utils tests ───────────────────────────────────────────────────────

describe('vector.utils', () => {
  describe('formatVectorForPg', () => {
    it('formats a valid 512-dim array correctly', () => {
      const embedding = makeEmbedding();
      const str = formatVectorForPg(embedding);
      expect(str).toMatch(/^\[.+\]$/);
      expect(str.split(',').length).toBe(512);
    });

    it('throws on wrong dimension (e.g. 256)', () => {
      expect(() => formatVectorForPg(new Array(256).fill(0))).toThrow('512');
    });

    it('throws on NaN values', () => {
      const bad = makeEmbedding();
      bad[5] = NaN;
      expect(() => formatVectorForPg(bad)).toThrow('NaN');
    });

    it('throws on Infinity values', () => {
      const bad = makeEmbedding();
      bad[10] = Infinity;
      expect(() => formatVectorForPg(bad)).toThrow('Infinity');
    });
  });

  describe('parsePgVector', () => {
    it('round-trips through formatVectorForPg', () => {
      const original = makeEmbedding(1);
      const parsed = parsePgVector(formatVectorForPg(original));
      expect(parsed).toHaveLength(512);
      parsed.forEach((v, i) => expect(v).toBeCloseTo(original[i], 8));
    });

    it('throws on wrong dimension in string', () => {
      expect(() => parsePgVector('[0.1,0.2,0.3]')).toThrow('512');
    });
  });
});

// ── FaceRecognitionService tests ─────────────────────────────────────────────

describe('FaceRecognitionService', () => {
  let service: FaceRecognitionService;
  let prisma: jest.Mocked<
    Pick<PrismaService, '$queryRaw' | '$executeRaw' | 'systemConfiguration'>
  >;
  let redis: jest.Mocked<Pick<RedisService, 'get' | 'set'>>;

  const mockEmbedding = makeEmbedding();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FaceRecognitionService,
        {
          provide: PrismaService,
          useValue: {
            $queryRaw: jest.fn(),
            $executeRaw: jest.fn(),
            systemConfiguration: { findUnique: jest.fn() },
          },
        },
        {
          provide: RedisService,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
          },
        },
        {
          provide: OrthogonalTransformService,
          useValue: {
            getTransformedEmbedding: jest.fn().mockImplementation((arr) => arr),
            generateMatrix: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(FaceRecognitionService);
    prisma = module.get(PrismaService);
    redis = module.get(RedisService);
  });

  // ── Threshold resolution ──────────────────────────────────────────────────

  describe('resolveMinConfidence', () => {
    it('returns override directly without querying cache or DB', async () => {
      const result = await service.resolveMinConfidence(0.9);
      expect(result).toBe(0.9);
      expect(redis.get).not.toHaveBeenCalled();
    });

    it('returns Redis cached value when present', async () => {
      (redis.get as jest.Mock).mockResolvedValue('0.80');
      const result = await service.resolveMinConfidence();
      expect(result).toBe(0.8);
      expect(
        (
          prisma.systemConfiguration as jest.Mocked<
            typeof prisma.systemConfiguration
          >
        ).findUnique,
      ).not.toHaveBeenCalled();
    });

    it('reads DB value and caches it on Redis miss', async () => {
      (redis.get as jest.Mock).mockResolvedValue(null);
      (
        (
          prisma.systemConfiguration as jest.Mocked<
            typeof prisma.systemConfiguration
          >
        ).findUnique as jest.Mock
      ).mockResolvedValue({ configValue: '0.90' });

      const result = await service.resolveMinConfidence();
      expect(result).toBe(0.9);
      expect(redis.set).toHaveBeenCalledWith(
        'config:face_recognition.min_confidence',
        '0.9',
        300,
      );
    });

    it('falls back to default 0.85 when DB has no config row', async () => {
      (redis.get as jest.Mock).mockResolvedValue(null);
      (
        (
          prisma.systemConfiguration as jest.Mocked<
            typeof prisma.systemConfiguration
          >
        ).findUnique as jest.Mock
      ).mockResolvedValue(null);

      const result = await service.resolveMinConfidence();
      expect(result).toBe(0.85);
    });
  });

  // ── verifyStudentFace ─────────────────────────────────────────────────────

  describe('verifyStudentFace', () => {
    beforeEach(() => {
      // Redis miss → DB returns seeded value 0.85
      (redis.get as jest.Mock).mockResolvedValue('0.85');
    });

    it('returns isMatch=true when similarity >= 0.85', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([
        { studentId: STUDENT_ID, distance: MOCK_DISTANCE },
      ]);

      const result: FaceMatchResultDto = await service.verifyStudentFace(
        STUDENT_ID,
        mockEmbedding,
      );

      expect(result.isMatch).toBe(true);
      expect(result.distance).toBeCloseTo(MOCK_DISTANCE, 5);
      expect(result.similarity).toBeCloseTo(1 - MOCK_DISTANCE, 5); // 0.92
      expect(result.failureReason).toBeUndefined();
    });

    it('returns isMatch=false with LOW_SIMILARITY when distance is too large', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([
        { studentId: STUDENT_ID, distance: MOCK_DISTANCE_TOO_FAR },
      ]);

      const result = await service.verifyStudentFace(STUDENT_ID, mockEmbedding);

      expect(result.isMatch).toBe(false);
      expect(result.failureReason).toBe('LOW_SIMILARITY');
      expect(result.similarity).toBeCloseTo(0.8, 5);
    });

    it('returns isMatch=false with NOT_REGISTERED when no embedding row exists', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);

      const result = await service.verifyStudentFace(STUDENT_ID, mockEmbedding);

      expect(result.isMatch).toBe(false);
      expect(result.failureReason).toBe('NOT_REGISTERED');
      expect(result.distance).toBeNull();
      expect(result.similarity).toBeNull();
    });

    it('respects overrideThreshold without hitting Redis or DB', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([
        { studentId: STUDENT_ID, distance: 0.18 }, // similarity 0.82
      ]);

      // Override threshold to 0.80 → 0.82 >= 0.80 → should match
      const result = await service.verifyStudentFace(
        STUDENT_ID,
        mockEmbedding,
        0.8,
      );
      expect(result.isMatch).toBe(true);
      expect(result.minConfidenceThreshold).toBe(0.8);
      expect(redis.get).not.toHaveBeenCalled();
    });
  });

  // ── registerStudentFace ───────────────────────────────────────────────────

  describe('registerStudentFace', () => {
    it('calls $executeRaw and resolves when row is updated', async () => {
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);
      await expect(
        service.registerStudentFace(STUDENT_ID, mockEmbedding),
      ).resolves.toBeUndefined();
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('throws when no student_profile row exists (affectedRows=0)', async () => {
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(0);
      await expect(
        service.registerStudentFace(STUDENT_ID, mockEmbedding),
      ).rejects.toThrow('student_profile row not found');
    });

    it('throws when embedding has wrong dimension', async () => {
      await expect(
        service.registerStudentFace(STUDENT_ID, new Array(256).fill(0)),
      ).rejects.toThrow('512');
    });
  });
});
