import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { GeoCheckResultDto } from './dto/geo-check-result.dto';
import { GeofencingService } from './geofencing.service';
import {
  GEO_ROOM_CACHE_KEY_PREFIX,
  GEO_ROOM_CACHE_TTL_SECONDS,
} from './geofencing.constants';

// ── Test fixtures ─────────────────────────────────────────────────────────────

const ROOM_ID = 'aaaaaaaa-0000-7000-8000-000000000001';

/**
 * Coordinates for Ho Chi Minh City University of Technology (Dĩ An campus).
 * Used as the "room centroid" in all tests.
 */
const ROOM_LNG = 106.772_07;
const ROOM_LAT = 10.879_12;
const ROOM_RADIUS = 100; // metres
const ROOM_EWKT = `SRID=4326;POINT(${ROOM_LNG} ${ROOM_LAT})`;

/** Student standing 50 m away — should be within 100 m radius. */
const STUDENT_LAT_NEAR = 10.879_57; // ~50 m north
const STUDENT_LNG_NEAR = 106.772_07;

/** Student 500 m away — should be outside 100 m radius. */
const STUDENT_LAT_FAR = 10.883_62; // ~500 m north
const STUDENT_LNG_FAR = 106.772_07;

/** Full DB row returned on cache miss. */
const FULL_ROW_NEAR = {
  is_within: true,
  distance_metres: 50.0,
  radius: ROOM_RADIUS,
  location_ewkt: ROOM_EWKT,
};

const FULL_ROW_FAR = {
  is_within: false,
  distance_metres: 500.0,
  radius: ROOM_RADIUS,
  location_ewkt: ROOM_EWKT,
};

/** Cached row (no location_ewkt, narrower type). */
const CACHED_GEO = {
  radiusMetres: ROOM_RADIUS,
  locationEwkt: ROOM_EWKT,
};

/** Cached query result rows (no JOIN, EWKT passed directly). */
const CACHED_ROW_NEAR = {
  is_within: true,
  distance_metres: 50.0,
  radius: ROOM_RADIUS,
};

const CACHED_ROW_FAR = {
  is_within: false,
  distance_metres: 500.0,
  radius: ROOM_RADIUS,
};

// ── Test suite ────────────────────────────────────────────────────────────────

describe('GeofencingService', () => {
  let service: GeofencingService;
  let prisma: jest.Mocked<Pick<PrismaService, '$queryRaw'>>;
  let redis: jest.Mocked<Pick<RedisService, 'get' | 'set' | 'del'>>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GeofencingService,
        {
          provide: PrismaService,
          useValue: { $queryRaw: jest.fn() },
        },
        {
          provide: RedisService,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(GeofencingService);
    prisma = module.get(PrismaService);
    redis = module.get(RedisService);
  });

  // ── Coordinate validation ─────────────────────────────────────────────────

  describe('isStudentInRoomRange() — coordinate validation', () => {
    it('returns INVALID_COORDS for latitude > 90', async () => {
      const result = await service.isStudentInRoomRange(ROOM_ID, 91, 106);
      expect(result.isWithinRange).toBe(false);
      expect(result.failureReason).toBe('INVALID_COORDS');
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('returns INVALID_COORDS for latitude < -90', async () => {
      const result = await service.isStudentInRoomRange(ROOM_ID, -91, 106);
      expect(result.failureReason).toBe('INVALID_COORDS');
    });

    it('returns INVALID_COORDS for longitude > 180', async () => {
      const result = await service.isStudentInRoomRange(ROOM_ID, 10, 181);
      expect(result.failureReason).toBe('INVALID_COORDS');
    });

    it('returns INVALID_COORDS for longitude < -180', async () => {
      const result = await service.isStudentInRoomRange(ROOM_ID, 10, -181);
      expect(result.failureReason).toBe('INVALID_COORDS');
    });

    it('returns INVALID_COORDS for NaN latitude', async () => {
      const result = await service.isStudentInRoomRange(ROOM_ID, NaN, 106);
      expect(result.failureReason).toBe('INVALID_COORDS');
    });

    it('returns INVALID_COORDS for Infinity longitude', async () => {
      const result = await service.isStudentInRoomRange(ROOM_ID, 10, Infinity);
      expect(result.failureReason).toBe('INVALID_COORDS');
    });
  });

  // ── Cache miss — full DB query path ──────────────────────────────────────

  describe('isStudentInRoomRange() — cache miss (full DB query)', () => {
    beforeEach(() => {
      // Simulate Redis cache miss
      (redis.get as jest.Mock).mockResolvedValue(null);
    });

    it('returns isWithinRange=true when student is within radius', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([FULL_ROW_NEAR]);

      const result: GeoCheckResultDto = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      expect(result.isWithinRange).toBe(true);
      expect(result.distanceMetres).toBe(50);
      expect(result.allowedRadiusMetres).toBe(ROOM_RADIUS);
      expect(result.failureReason).toBeUndefined();
    });

    it('returns isWithinRange=false with OUT_OF_RANGE when student is too far', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([FULL_ROW_FAR]);

      const result = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_FAR,
        STUDENT_LNG_FAR,
      );

      expect(result.isWithinRange).toBe(false);
      expect(result.failureReason).toBe('OUT_OF_RANGE');
      expect(result.distanceMetres).toBe(500);
    });

    it('returns ROOM_NOT_FOUND when DB returns empty rows', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);

      const result = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      expect(result.isWithinRange).toBe(false);
      expect(result.failureReason).toBe('ROOM_NOT_FOUND');
      expect(result.distanceMetres).toBe(0);
    });

    it('warms the Redis cache after a successful DB query', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([FULL_ROW_NEAR]);

      await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      // Allow void warmCache() to settle
      await new Promise((r) => setImmediate(r));

      expect(redis.set).toHaveBeenCalledWith(
        `${GEO_ROOM_CACHE_KEY_PREFIX}${ROOM_ID}`,
        JSON.stringify(CACHED_GEO),
        GEO_ROOM_CACHE_TTL_SECONDS,
      );
    });

    it('does not fail when Redis SET throws during cache warm', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([FULL_ROW_NEAR]);
      (redis.set as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));

      // Should resolve normally despite Redis failure
      await expect(
        service.isStudentInRoomRange(
          ROOM_ID,
          STUDENT_LAT_NEAR,
          STUDENT_LNG_NEAR,
        ),
      ).resolves.toBeDefined();
    });
  });

  // ── Cache hit path ────────────────────────────────────────────────────────

  describe('isStudentInRoomRange() — cache hit', () => {
    beforeEach(() => {
      (redis.get as jest.Mock).mockResolvedValue(JSON.stringify(CACHED_GEO));
    });

    it('returns isWithinRange=true using cached room geometry', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([CACHED_ROW_NEAR]);

      const result = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      expect(result.isWithinRange).toBe(true);
      expect(result.distanceMetres).toBe(50);
    });

    it('returns isWithinRange=false with OUT_OF_RANGE on cache hit', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([CACHED_ROW_FAR]);

      const result = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_FAR,
        STUDENT_LNG_FAR,
      );

      expect(result.isWithinRange).toBe(false);
      expect(result.failureReason).toBe('OUT_OF_RANGE');
    });

    it('does NOT touch the room table (no full DB query)', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([CACHED_ROW_NEAR]);

      await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      // Should only call $queryRaw once (cached query, not the full JOIN query)
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('does NOT call Redis SET on cache hit', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([CACHED_ROW_NEAR]);

      await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      expect(redis.set).not.toHaveBeenCalled();
    });
  });

  // ── Cache resilience ──────────────────────────────────────────────────────

  describe('isStudentInRoomRange() — Redis resilience', () => {
    it('falls back to DB when Redis GET throws', async () => {
      (redis.get as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([FULL_ROW_NEAR]);

      const result = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      expect(result.isWithinRange).toBe(true);
    });

    it('falls back to DB on corrupted JSON in cache', async () => {
      (redis.get as jest.Mock).mockResolvedValue('{not valid json');
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([FULL_ROW_NEAR]);

      const result = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      expect(result.isWithinRange).toBe(true);
    });

    it('falls back to DB when cached value has wrong shape', async () => {
      (redis.get as jest.Mock).mockResolvedValue(
        JSON.stringify({ unexpected: 'shape' }),
      );
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([FULL_ROW_NEAR]);

      const result = await service.isStudentInRoomRange(
        ROOM_ID,
        STUDENT_LAT_NEAR,
        STUDENT_LNG_NEAR,
      );

      expect(result.isWithinRange).toBe(true);
    });
  });

  // ── invalidateRoomCache ───────────────────────────────────────────────────

  describe('invalidateRoomCache()', () => {
    it('deletes the correct Redis key', async () => {
      await service.invalidateRoomCache(ROOM_ID);

      expect(redis.del).toHaveBeenCalledWith(
        `${GEO_ROOM_CACHE_KEY_PREFIX}${ROOM_ID}`,
      );
    });

    it('propagates Redis failure (invalidation must not be silently ignored)', async () => {
      (redis.del as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(service.invalidateRoomCache(ROOM_ID)).rejects.toThrow(
        'ECONNREFUSED',
      );
    });
  });
});
