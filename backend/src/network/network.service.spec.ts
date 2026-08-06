/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import { NetworkService } from './network.service';
import {
  NETWORK_CACHE_KEY,
  NETWORK_CACHE_TTL_SECONDS,
} from './network.constants';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('NetworkService', () => {
  let service: NetworkService;
  let prisma: jest.Mocked<PrismaService>;
  let redis: jest.Mocked<RedisService>;

  const CACHED_CIDRS = ['172.16.0.0/12', '10.10.0.0/16'];

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NetworkService,
        {
          provide: RedisService,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            allowedNetwork: {
              findMany: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get(NetworkService);
    prisma = module.get(PrismaService);
    redis = module.get(RedisService);
  });

  describe('isIpAllowed()', () => {
    it('returns true when the IP is inside a cached CIDR, without touching the DB', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('172.16.3.9')).resolves.toBe(true);
      expect(prisma.allowedNetwork.findMany).not.toHaveBeenCalled();
    });

    it('returns false when the IP is outside all cached CIDRs', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('8.8.8.8')).resolves.toBe(false);
    });

    it('cache miss: loads CIDRs from the DB, warms the cache, and answers', async () => {
      redis.get.mockResolvedValue(null);
      (prisma.allowedNetwork.findMany as jest.Mock).mockResolvedValue([
        {
          networkId: 'n-1',
          networkName: 'Campus-LAN-A',
          ipAddress: '172.16.0.0/12',
        },
        {
          networkId: 'n-2',
          networkName: 'Campus-LAN-B',
          ipAddress: '10.10.0.0/16',
        },
      ]);

      await expect(service.isIpAllowed('10.10.4.4')).resolves.toBe(true);
      expect(redis.set).toHaveBeenCalledWith(
        NETWORK_CACHE_KEY,
        JSON.stringify(CACHED_CIDRS),
        NETWORK_CACHE_TTL_SECONDS,
      );
    });

    it('corrupted cache value: falls back to the DB', async () => {
      redis.get.mockResolvedValue('{not json');
      (prisma.allowedNetwork.findMany as jest.Mock).mockResolvedValue([
        {
          networkId: 'n-2',
          networkName: 'Campus-LAN-B',
          ipAddress: '10.10.0.0/16',
        },
      ]);

      await expect(service.isIpAllowed('10.10.9.9')).resolves.toBe(true);
    });

    it('non-array cache value: falls back to the DB', async () => {
      redis.get.mockResolvedValue(JSON.stringify({ unexpected: 'shape' }));
      (prisma.allowedNetwork.findMany as jest.Mock).mockResolvedValue([
        {
          networkId: 'n-1',
          networkName: 'Campus-LAN-A',
          ipAddress: '172.16.0.0/12',
        },
      ]);

      await expect(service.isIpAllowed('172.16.1.1')).resolves.toBe(true);
    });

    it('Redis GET failure: still validates via the DB (cache is not a gate)', async () => {
      redis.get.mockRejectedValue(new Error('ECONNREFUSED'));
      (prisma.allowedNetwork.findMany as jest.Mock).mockResolvedValue([
        {
          networkId: 'n-1',
          networkName: 'Campus-LAN-A',
          ipAddress: '172.16.0.0/12',
        },
      ]);

      await expect(service.isIpAllowed('172.16.1.1')).resolves.toBe(true);
    });

    it('Redis SET failure: does not fail the request', async () => {
      redis.get.mockResolvedValue(null);
      redis.set.mockRejectedValue(new Error('ECONNREFUSED'));
      (prisma.allowedNetwork.findMany as jest.Mock).mockResolvedValue([
        {
          networkId: 'n-1',
          networkName: 'Campus-LAN-A',
          ipAddress: '172.16.0.0/12',
        },
      ]);

      await expect(service.isIpAllowed('172.16.1.1')).resolves.toBe(true);
    });

    it('DB failure: propagates so callers can deny (fail-closed)', async () => {
      redis.get.mockResolvedValue(null);
      (prisma.allowedNetwork.findMany as jest.Mock).mockRejectedValue(
        new Error('DB down'),
      );

      await expect(service.isIpAllowed('172.16.1.1')).rejects.toThrow(
        'DB down',
      );
    });

    it('skips malformed CIDR rows and still evaluates the valid ones', async () => {
      redis.get.mockResolvedValue(null);
      (prisma.allowedNetwork.findMany as jest.Mock).mockResolvedValue([
        { networkId: 'n-bad', networkName: 'Broken', ipAddress: 'not-a-cidr' },
        {
          networkId: 'n-ok',
          networkName: 'Campus-LAN-B',
          ipAddress: '10.10.0.0/16',
        },
      ]);

      await expect(service.isIpAllowed('10.10.4.4')).resolves.toBe(true);
    });

    it('returns false when every configured CIDR is malformed', async () => {
      redis.get.mockResolvedValue(JSON.stringify(['not-a-cidr']));

      await expect(service.isIpAllowed('172.16.3.9')).resolves.toBe(false);
    });

    it('empty cached array: returns false without touching the DB', async () => {
      redis.get.mockResolvedValue(JSON.stringify([]));

      await expect(service.isIpAllowed('172.16.3.9')).resolves.toBe(false);
      expect(prisma.allowedNetwork.findMany).not.toHaveBeenCalled();
    });

    it('mixed-type cached array: shape guard rejects and falls back to the DB', async () => {
      redis.get.mockResolvedValue(JSON.stringify(['172.16.0.0/12', 42]));
      (prisma.allowedNetwork.findMany as jest.Mock).mockResolvedValue([
        {
          networkId: 'n-1',
          networkName: 'Campus-LAN-A',
          ipAddress: '172.16.0.0/12',
        },
      ]);

      await expect(service.isIpAllowed('172.16.1.1')).resolves.toBe(true);
    });

    it('warm cache with only malformed CIDRs: returns false without touching the DB', async () => {
      redis.get.mockResolvedValue(JSON.stringify(['not-a-cidr']));

      await expect(service.isIpAllowed('172.16.3.9')).resolves.toBe(false);
      expect(prisma.allowedNetwork.findMany).not.toHaveBeenCalled();
    });

    it('returns false for an IPv6 client IP (no IPv6 ranges configured)', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('fe80::1')).resolves.toBe(false);
    });

    it('returns false for an invalid IP string', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('999.999.999.999')).resolves.toBe(false);
    });
  });

  describe('invalidateCache()', () => {
    it('deletes the cache key', async () => {
      await service.invalidateCache();
      expect(redis.del).toHaveBeenCalledWith(NETWORK_CACHE_KEY);
    });

    it('propagates a Redis failure (invalidation must not be silently ignored)', async () => {
      redis.del.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(service.invalidateCache()).rejects.toThrow('ECONNREFUSED');
    });
  });
});
