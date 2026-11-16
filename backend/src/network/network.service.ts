import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ipInCidr, isValidCidr, normalizeToCidr } from './cidr.utils';
import {
  NETWORK_CACHE_KEY,
  NETWORK_CACHE_TTL_SECONDS,
} from './network.constants';
import { CreateNetworkDto } from './dto/create-network.dto';
import { UpdateNetworkDto } from './dto/update-network.dto';
import { NetworkQueryDto } from './dto/network-query.dto';
import {
  DeleteNetworkResponseDto,
  NetworkResponseDto,
  PaginatedNetworkResponseDto,
  PaginationMetaDto,
} from './dto/network-response.dto';

/**
 * NetworkService — checks a client IP against the allowed_network CIDR
 * whitelist (Layer 1 of the three-layer check-in validation).
 *
 * Cache-first contract:
 *  - Redis GET/SET failures are logged and skipped — the cache is an
 *    optimization, not a security gate, so we fall back to the DB.
 *  - A DB read failure PROPAGATES (fail-closed) so the caller can deny the
 *    check-in. Verifying against a stale or empty list is never allowed.
 *
 * Admin CRUD methods invalidate the Redis cache after every write.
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

  // ── Admin CRUD ─────────────────────────────────────────────────────────────

  /**
   * Create a new allowed network entry.
   */
  async createNetwork(
    dto: CreateNetworkDto,
    adminId: string,
  ): Promise<NetworkResponseDto> {
    const normalizedIp = normalizeToCidr(dto.ipAddress);

    // Unique constraint on ipAddress — return 409 cleanly
    const existing = await this.prisma.allowedNetwork.findUnique({
      where: { ipAddress: normalizedIp },
    });
    if (existing) {
      throw new ConflictException(
        `A network with IP/CIDR '${normalizedIp}' already exists.`,
      );
    }

    const network = await this.prisma.$transaction(async (tx) => {
      const created = await tx.allowedNetwork.create({
        data: {
          networkName: dto.networkName,
          ipAddress: normalizedIp,
          description: dto.description ?? null,
          isActive: dto.isActive ?? true,
          createdBy: adminId,
          updatedBy: adminId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'NETWORK_CREATE',
          status: 'success',
          payloadDetails: {
            networkId: created.networkId,
            networkName: dto.networkName,
            ipAddress: normalizedIp,
          },
        },
      });

      return created;
    });

    await this.invalidateCache();
    this.logger.log(
      `Admin ${adminId} created network ${network.networkId} (${normalizedIp})`,
    );
    return this.mapNetwork(network);
  }

  /**
   * List allowed networks (paginated, filtered, sorted).
   */
  async listNetworks(
    query: NetworkQueryDto,
  ): Promise<PaginatedNetworkResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const where: any = {};
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search) {
      where.OR = [
        { networkName: { contains: query.search, mode: 'insensitive' } },
        { ipAddress: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [networks, total] = await this.prisma.$transaction([
      this.prisma.allowedNetwork.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.allowedNetwork.count({ where }),
    ]);

    const data = networks.map((n) => this.mapNetwork(n));
    const meta: PaginationMetaDto = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };

    return new PaginatedNetworkResponseDto(data, meta);
  }

  /**
   * Get a single allowed network by ID.
   */
  async getNetworkById(networkId: string): Promise<NetworkResponseDto> {
    const network = await this.prisma.allowedNetwork.findUnique({
      where: { networkId },
    });
    if (!network) {
      throw new NotFoundException(`Network ${networkId} not found.`);
    }
    return this.mapNetwork(network);
  }

  /**
   * Update an allowed network entry.
   */
  async updateNetwork(
    networkId: string,
    dto: UpdateNetworkDto,
    adminId: string,
  ): Promise<NetworkResponseDto> {
    const existing = await this.prisma.allowedNetwork.findUnique({
      where: { networkId },
    });
    if (!existing) {
      throw new NotFoundException(`Network ${networkId} not found.`);
    }

    const normalizedIp =
      dto.ipAddress !== undefined ? normalizeToCidr(dto.ipAddress) : undefined;

    // Unique conflict check if changing ipAddress
    if (normalizedIp !== undefined && normalizedIp !== existing.ipAddress) {
      const conflict = await this.prisma.allowedNetwork.findUnique({
        where: { ipAddress: normalizedIp },
      });
      if (conflict) {
        throw new ConflictException(
          `A network with IP/CIDR '${normalizedIp}' already exists.`,
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const network = await tx.allowedNetwork.update({
        where: { networkId },
        data: {
          ...(dto.networkName !== undefined && {
            networkName: dto.networkName,
          }),
          ...(normalizedIp !== undefined && { ipAddress: normalizedIp }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          updatedBy: adminId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'NETWORK_UPDATE',
          status: 'success',
          payloadDetails: {
            networkId,
            updatedFields: Object.keys(dto).filter(
              (k) => (dto as any)[k] !== undefined,
            ),
          },
        },
      });

      return network;
    });

    await this.invalidateCache();
    this.logger.log(`Admin ${adminId} updated network ${networkId}`);
    return this.mapNetwork(updated);
  }

  /**
   * Delete an allowed network entry.
   */
  async deleteNetwork(
    networkId: string,
    adminId: string,
  ): Promise<DeleteNetworkResponseDto> {
    const network = await this.prisma.allowedNetwork.findUnique({
      where: { networkId },
    });
    if (!network) {
      throw new NotFoundException(`Network ${networkId} not found.`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.allowedNetwork.delete({ where: { networkId } });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'NETWORK_DELETE',
          status: 'success',
          payloadDetails: {
            deletedNetworkId: networkId,
            networkName: network.networkName,
            ipAddress: network.ipAddress,
          },
        },
      });
    });

    await this.invalidateCache();
    this.logger.log(
      `Admin ${adminId} deleted network ${networkId} (${network.ipAddress})`,
    );
    return {
      message: 'Network permanently deleted.',
      deletedNetworkId: networkId,
    };
  }

  // ── Private: cache helpers ─────────────────────────────────────────────────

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
      where: { isActive: true },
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

  // ── Private: response mapper ───────────────────────────────────────────────

  private mapNetwork(n: any): NetworkResponseDto {
    return new NetworkResponseDto({
      networkId: n.networkId,
      networkName: n.networkName,
      ipAddress: n.ipAddress,
      description: n.description ?? null,
      isActive: n.isActive,
      createdAt: n.createdAt ?? null,
      updatedAt: n.updatedAt ?? null,
    });
  }
}
