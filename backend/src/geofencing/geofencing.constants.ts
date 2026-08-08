/**
 * geofencing.constants.ts
 *
 * Shared constants for the GeofencingService.
 * Mirrors the pattern used in network.constants.ts.
 */

/** Redis key prefix for caching room geofence metadata (roomId → radius). */
export const GEO_ROOM_CACHE_KEY_PREFIX = 'geo:room:';

/**
 * TTL for cached room geometry.
 * 10 minutes — room radius changes infrequently; a short TTL ensures
 * stale values are evicted without excessive DB round-trips.
 */
export const GEO_ROOM_CACHE_TTL_SECONDS = 600;

/**
 * WGS-84 SRID used by the geography(Point,4326) column in the `room` table.
 * Must match the SRID embedded in all $queryRaw PostGIS expressions.
 */
export const GEO_SRID = 4326;
