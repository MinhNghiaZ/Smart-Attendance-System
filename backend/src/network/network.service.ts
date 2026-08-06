import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ipInCidr, isValidCidr } from './cidr.utils';
import {
  NETWORK_CACHE_KEY,
  NETWORK_CACHE_TTL_SECONDS,
} from './network.constants';

/**
 * NetworkService — checks a client IP against the allowed_network CIDR
 * whitelist (Layer 1 of the three-layer check-in validation).
 *
 * Cache-first contract:
 *  - Redis GET/SET failures are logged and skipped — the cache is an
 *    optimization, not a security gate, so we fall back to the DB.
 *  - A DB read failure PROPAGATES (fail-closed) so the caller can deny the
 *    check-in. Verifying against a stale or empty list is never allowed.
 */
@Injectable()
export class NetworkService {
  private readonly logger = new Logger(NetworkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * True when `ip` falls within any configured allowed network CIDR.
   * Rejects on DB failure (fail-closed).
   */
  async isIpAllowed(ip: string): Promise<boolean> {
    const cidrs = await this.getAllowedCidrs();

    for (const cidr of cidrs) {
      if (!isValidCidr(cidr)) {
        this.logger.warn(`Skipping malformed allowed_network CIDR: ${cidr}`);
        continue;
      }
      if (ipInCidr(ip, cidr)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Drop the cached CIDR list. Propagates Redis errors so an admin-triggered
   * invalidation is never silently lost.
   */
  async invalidateCache(): Promise<void> {
    await this.redis.del(NETWORK_CACHE_KEY);
  }

  private async getAllowedCidrs(): Promise<string[]> {
    let cached: string | null = null;
    try {
      cached = await this.redis.get(NETWORK_CACHE_KEY);
    } catch (err) {
      this.logger.warn(
        `Redis GET failed for allowed networks; falling back to DB: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    if (cached !== null) {
      try {
        const parsed: unknown = JSON.parse(cached);
        if (
          Array.isArray(parsed) &&
          parsed.every((c) => typeof c === 'string')
        ) {
          return parsed;
        }
      } catch (err) {
        this.logger.warn(
          `Corrupted ${NETWORK_CACHE_KEY} value; reloading from DB: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    const rows = await this.prisma.allowedNetwork.findMany({
      select: { ipAddress: true },
    });
    const cidrs = rows.map((row) => row.ipAddress);

    try {
      await this.redis.set(
        NETWORK_CACHE_KEY,
        JSON.stringify(cidrs),
        NETWORK_CACHE_TTL_SECONDS,
      );
    } catch (err) {
      this.logger.warn(
        `Redis SET failed for allowed networks; continuing without cache: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    return cidrs;
  }
}
