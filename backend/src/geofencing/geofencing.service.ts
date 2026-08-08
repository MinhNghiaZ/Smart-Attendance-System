import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { GeoCheckResultDto } from './dto/geo-check-result.dto';
import {
  GEO_ROOM_CACHE_KEY_PREFIX,
  GEO_ROOM_CACHE_TTL_SECONDS,
} from './geofencing.constants';

/**
 * Raw row returned by the geofencing $queryRaw.
 * ST_DWithin returns a boolean; ST_Distance returns DOUBLE PRECISION.
 */
interface GeoQueryRow {
  is_within: boolean;
  distance_metres: number;
  radius: number;
}

/**
 * Cached room geometry shape stored in Redis.
 */
interface CachedRoomGeo {
  /** Room radius in metres as configured in the room table. */
  radiusMetres: number;
  /**
   * PostGIS EWKT string (e.g. "SRID=4326;POINT(106.660172 10.762622)").
   * Produced by ST_AsEWKT() and stored in Redis so the cached path can
   * avoid joining the room table on subsequent requests.
   */
  locationEwkt: string;
}

/**
 * GeofencingService — PostGIS-backed GPS boundary check (Layer 2 of check-in).
 *
 * Strategy:
 *  1. Redis cache for room geometry (locationEwkt + radius).
 *     - Cache hit  → pure in-DB ST_DWithin using the cached EWKT (no room JOIN).
 *     - Cache miss → full query joining room table, then warm cache.
 *  2. Fail-closed: if the room is not found in DB, return ROOM_NOT_FOUND, not an
 *     exception — the caller (worker processor) treats this as a hard validation
 *     failure and rejects check-in without retrying.
 *  3. Invalid coordinate inputs return INVALID_COORDS immediately (no DB hit).
 *
 * SQL technique:
 *   ST_DWithin(geography, geography, radius_metres)   — uses GiST index
 *   ST_Distance(geography, geography)                 — metres on a sphere
 *   Both functions use geodetic distance (SRID 4326), accurate to ~0.3%.
 *
 * Index note:
 *   The GiST index on room.location (added in migration SQL) allows
 *   ST_DWithin to prune the room table in O(log n) rather than a full scan.
 *   Because we filter on room_id (PK) first, the planner typically uses the PK
 *   index to fetch 1 row, then evaluates the geography functions in-memory.
 */
@Injectable()
export class GeofencingService {
  private readonly logger = new Logger(GeofencingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Check whether a student's GPS coordinates fall within the allowed radius
   * of the room assigned to a given class session schedule.
   *
   * @param roomId   UUID of the room (from class_session → section_schedule).
   * @param lat      Student's latitude  (WGS-84, decimal degrees, −90..90).
   * @param lng      Student's longitude (WGS-84, decimal degrees, −180..180).
   */
  async isStudentInRoomRange(
    roomId: string,
    lat: number,
    lng: number,
  ): Promise<GeoCheckResultDto> {
    // ── 1. Guard: validate coordinate ranges ─────────────────────────────────
    if (!this.isValidCoordinate(lat, lng)) {
      this.logger.warn(
        `Invalid GPS coordinates received: lat=${lat}, lng=${lng}`,
      );
      return new GeoCheckResultDto({
        isWithinRange: false,
        distanceMetres: 0,
        allowedRadiusMetres: 0,
        failureReason: 'INVALID_COORDS',
      });
    }

    // ── 2. Try cache-accelerated path ─────────────────────────────────────────
    const cached = await this.getCachedRoomGeo(roomId);
    if (cached !== null) {
      return this.runCachedQuery(roomId, lat, lng, cached);
    }

    // ── 3. Cache miss — full DB query + cache warm ────────────────────────────
    return this.runFullQuery(roomId, lat, lng);
  }

  /**
   * Evict the cached room geometry for a given room.
   * Call this when a room's location or radius is updated via the Admin API.
   * Propagates Redis errors so an admin-triggered invalidation is never silently lost.
   */
  async invalidateRoomCache(roomId: string): Promise<void> {
    await this.redis.del(`${GEO_ROOM_CACHE_KEY_PREFIX}${roomId}`);
    this.logger.log(`Evicted geofence cache for room ${roomId}`);
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  /**
   * True when lat/lng are finite numbers within the WGS-84 range.
   */
  private isValidCoordinate(lat: number, lng: number): boolean {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  }

  /**
   * Retrieve cached room geometry from Redis.
   * Returns null on cache miss OR any Redis / parse failure (fail-open for cache).
   */
  private async getCachedRoomGeo(
    roomId: string,
  ): Promise<CachedRoomGeo | null> {
    const cacheKey = `${GEO_ROOM_CACHE_KEY_PREFIX}${roomId}`;
    let raw: string | null = null;

    try {
      raw = await this.redis.get(cacheKey);
    } catch (err) {
      this.logger.warn(
        `Redis GET failed for room ${roomId}; falling back to DB: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return null;
    }

    if (raw === null) return null;

    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        parsed !== null &&
        typeof parsed === 'object' &&
        'radiusMetres' in parsed &&
        'locationEwkt' in parsed &&
        typeof (parsed as CachedRoomGeo).radiusMetres === 'number' &&
        typeof (parsed as CachedRoomGeo).locationEwkt === 'string'
      ) {
        return parsed as CachedRoomGeo;
      }
      this.logger.warn(
        `Corrupted geo cache for room ${roomId}; reloading from DB`,
      );
    } catch {
      this.logger.warn(
        `Failed to parse geo cache JSON for room ${roomId}; reloading from DB`,
      );
    }

    return null;
  }

  /**
   * Warm the Redis cache for a room.
   * Redis SET failures are logged and swallowed — caching is an optimisation,
   * never a security gate. The next request will simply re-query the DB.
   */
  private async warmCache(roomId: string, geo: CachedRoomGeo): Promise<void> {
    const cacheKey = `${GEO_ROOM_CACHE_KEY_PREFIX}${roomId}`;
    try {
      await this.redis.set(
        cacheKey,
        JSON.stringify(geo),
        GEO_ROOM_CACHE_TTL_SECONDS,
      );
    } catch (err) {
      this.logger.warn(
        `Redis SET failed for room ${roomId}; continuing without cache: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  /**
   * Fast path: use a cached room EWKT + radius to run the PostGIS check
   * without joining the room table.
   *
   * EWKT format from ST_AsEWKT: "SRID=4326;POINT(lng lat)"
   * We reconstruct the geography using ST_GeomFromEWKT(ewkt)::geography.
   *
   * Security note: `cached.locationEwkt` originates from PostGIS ST_AsEWKT()
   * output stored in our own Redis. It is passed as a Prisma-interpolated
   * parameter in the tagged template — sanitised at the driver level.
   */
  private async runCachedQuery(
    roomId: string,
    lat: number,
    lng: number,
    cached: CachedRoomGeo,
  ): Promise<GeoCheckResultDto> {
    this.logger.debug(
      `[geo cache HIT] room=${roomId} radius=${cached.radiusMetres}m`,
    );

    const rows = await this.prisma.$queryRaw<GeoQueryRow[]>`
      SELECT
        ST_DWithin(
          ST_GeomFromEWKT(${cached.locationEwkt})::geography,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          ${cached.radiusMetres}
        )                                 AS is_within,
        ST_Distance(
          ST_GeomFromEWKT(${cached.locationEwkt})::geography,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        )                                 AS distance_metres,
        ${cached.radiusMetres}::int       AS radius
    `;

    // Defensive: a SELECT with no FROM always returns 1 row
    /* istanbul ignore next */
    if (rows.length === 0) {
      return this.buildOutOfRange(cached.radiusMetres);
    }

    return this.buildResult(rows[0]);
  }

  /**
   * Full DB path (cache miss): JOIN room table, extract geometry via
   * ST_AsEWKT, run ST_DWithin, then warm the cache.
   *
   * All parameters are Prisma-interpolated via the tagged template —
   * no string concatenation, no SQL injection risk.
   */
  private async runFullQuery(
    roomId: string,
    lat: number,
    lng: number,
  ): Promise<GeoCheckResultDto> {
    this.logger.debug(`[geo cache MISS] querying DB for room ${roomId}`);

    /**
     * Query plan (Postgres + PostGIS):
     *  1. Index scan on room.room_id (PK) → 1 row
     *  2. ST_DWithin / ST_Distance evaluated in-memory on that single row
     *  3. ST_AsEWKT serialised for cache storage
     */
    const rows = await this.prisma.$queryRaw<
      (GeoQueryRow & { location_ewkt: string })[]
    >`
      SELECT
        ST_DWithin(
          r.location::geography,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          r.radius
        )                          AS is_within,
        ST_Distance(
          r.location::geography,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        )                          AS distance_metres,
        r.radius                   AS radius,
        ST_AsEWKT(r.location)      AS location_ewkt
      FROM room r
      WHERE r.room_id = ${roomId}::uuid
    `;

    if (rows.length === 0) {
      this.logger.warn(`Room ${roomId} not found in DB during geofence check`);
      return new GeoCheckResultDto({
        isWithinRange: false,
        distanceMetres: 0,
        allowedRadiusMetres: 0,
        failureReason: 'ROOM_NOT_FOUND',
      });
    }

    const row = rows[0];

    // Warm cache asynchronously — do NOT await to avoid adding latency
    void this.warmCache(roomId, {
      radiusMetres: row.radius,
      locationEwkt: row.location_ewkt,
    });

    return this.buildResult(row);
  }

  /** Build a GeoCheckResultDto from a raw DB row. */
  private buildResult(row: GeoQueryRow): GeoCheckResultDto {
    const isWithinRange = Boolean(row.is_within);
    const distanceMetres = Number(row.distance_metres);
    const allowedRadiusMetres = Number(row.radius);

    this.logger.debug(
      `Geofence result: distance=${distanceMetres.toFixed(1)}m, ` +
        `radius=${allowedRadiusMetres}m, within=${isWithinRange}`,
    );

    return new GeoCheckResultDto({
      isWithinRange,
      distanceMetres,
      allowedRadiusMetres,
      failureReason: isWithinRange ? undefined : 'OUT_OF_RANGE',
    });
  }

  /** Convenience builder for failure cases where distance is unknown. */
  private buildOutOfRange(radiusMetres: number): GeoCheckResultDto {
    return new GeoCheckResultDto({
      isWithinRange: false,
      distanceMetres: 0,
      allowedRadiusMetres: radiusMetres,
      failureReason: 'OUT_OF_RANGE',
    });
  }
}
