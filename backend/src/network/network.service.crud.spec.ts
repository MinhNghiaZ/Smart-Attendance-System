import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { NetworkService } from './network.service';
import { CreateNetworkDto } from './dto/create-network.dto';

const mockPrisma = {
  allowedNetwork: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  $transaction: jest.fn(),
};

const mockRedis = {
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
};

describe('NetworkService — Admin CRUD', () => {
  let service: NetworkService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NetworkService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    service = module.get<NetworkService>(NetworkService);
    jest.clearAllMocks();
  });

  // ── createNetwork ───────────────────────────────────────────────────────────

  describe('createNetwork', () => {
    const dto: CreateNetworkDto = {
      networkName: 'Campus LAN',
      ipAddress: '172.16.0.0/12',
      isActive: true,
    };

    it('should create a network and invalidate cache', async () => {
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue(null);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          allowedNetwork: {
            create: jest.fn().mockResolvedValue({
              networkId: 'net-uuid',
              ...dto,
              description: null,
              createdAt: null,
              updatedAt: null,
            }),
          },
          auditLog: { create: jest.fn() },
        }),
      );
      mockRedis.del.mockResolvedValue(1);

      const result = await service.createNetwork(dto, 'admin-uuid');

      expect(result.ipAddress).toBe('172.16.0.0/12');
      expect(mockRedis.del).toHaveBeenCalled();
    });

    it('should throw ConflictException when IP already exists', async () => {
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue({
        networkId: 'existing',
      });

      await expect(service.createNetwork(dto, 'admin-uuid')).rejects.toThrow(
        ConflictException,
      );
    });

    it('should normalize bare IPv4 to /32 on createNetwork', async () => {
      const bareDto: CreateNetworkDto = {
        networkName: 'Gateway IP',
        ipAddress: '192.168.1.50',
      };
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue(null);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          allowedNetwork: {
            create: jest.fn().mockImplementation((args: any) => ({
              networkId: 'net-bare-v4',
              ...args.data,
              createdAt: null,
              updatedAt: null,
            })),
          },
          auditLog: { create: jest.fn() },
        }),
      );
      mockRedis.del.mockResolvedValue(1);

      const result = await service.createNetwork(bareDto, 'admin-uuid');

      expect(mockPrisma.allowedNetwork.findUnique).toHaveBeenCalledWith({
        where: { ipAddress: '192.168.1.50/32' },
      });
      expect(result.ipAddress).toBe('192.168.1.50/32');
    });

    it('should normalize bare IPv6 to /128 on createNetwork', async () => {
      const bareV6Dto: CreateNetworkDto = {
        networkName: 'Server IPv6',
        ipAddress: '2001:db8::1',
      };
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue(null);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          allowedNetwork: {
            create: jest.fn().mockImplementation((args: any) => ({
              networkId: 'net-bare-v6',
              ...args.data,
              createdAt: null,
              updatedAt: null,
            })),
          },
          auditLog: { create: jest.fn() },
        }),
      );
      mockRedis.del.mockResolvedValue(1);

      const result = await service.createNetwork(bareV6Dto, 'admin-uuid');

      expect(mockPrisma.allowedNetwork.findUnique).toHaveBeenCalledWith({
        where: { ipAddress: '2001:db8::1/128' },
      });
      expect(result.ipAddress).toBe('2001:db8::1/128');
    });

    it('should detect duplicate when creating bare IP that exists as /32', async () => {
      const bareDto: CreateNetworkDto = {
        networkName: 'Duplicate Check',
        ipAddress: '192.168.1.50',
      };
      mockPrisma.allowedNetwork.findUnique.mockImplementation(
        ({ where }: any) => {
          if (where.ipAddress === '192.168.1.50/32') {
            return Promise.resolve({ networkId: 'net-existing' });
          }
          return Promise.resolve(null);
        },
      );

      await expect(
        service.createNetwork(bareDto, 'admin-uuid'),
      ).rejects.toThrow(ConflictException);
    });
  });

  // ── getNetworkById ──────────────────────────────────────────────────────────

  describe('getNetworkById', () => {
    it('should return network when found', async () => {
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue({
        networkId: 'net-1',
        networkName: 'Test',
        ipAddress: '10.0.0.0/8',
        description: null,
        isActive: true,
        createdAt: null,
        updatedAt: null,
      });
      const result = await service.getNetworkById('net-1');
      expect(result.networkId).toBe('net-1');
    });

    it('should throw NotFoundException when not found', async () => {
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue(null);
      await expect(service.getNetworkById('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ── updateNetwork ───────────────────────────────────────────────────────────

  describe('updateNetwork', () => {
    it('should normalize bare IPv4 to /32 when updating ipAddress', async () => {
      mockPrisma.allowedNetwork.findUnique
        .mockResolvedValueOnce({
          networkId: 'net-1',
          networkName: 'Old Name',
          ipAddress: '10.0.0.0/8',
        }) // initial find
        .mockResolvedValueOnce(null); // conflict check for 192.168.1.99/32

      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          allowedNetwork: {
            update: jest.fn().mockImplementation((args: any) => ({
              networkId: 'net-1',
              networkName: 'Old Name',
              ...args.data,
              createdAt: null,
              updatedAt: null,
            })),
          },
          auditLog: { create: jest.fn() },
        }),
      );
      mockRedis.del.mockResolvedValue(1);

      const result = await service.updateNetwork(
        'net-1',
        { ipAddress: '192.168.1.99' },
        'admin-uuid',
      );

      expect(mockPrisma.allowedNetwork.findUnique).toHaveBeenNthCalledWith(2, {
        where: { ipAddress: '192.168.1.99/32' },
      });
      expect(result.ipAddress).toBe('192.168.1.99/32');
    });

    it('should throw ConflictException when updating to an IP that already exists on another network', async () => {
      mockPrisma.allowedNetwork.findUnique
        .mockResolvedValueOnce({
          networkId: 'net-1',
          networkName: 'Current Network',
          ipAddress: '10.0.0.0/8',
        }) // initial find
        .mockResolvedValueOnce({
          networkId: 'net-other',
          ipAddress: '192.168.1.99/32',
        }); // conflict found

      await expect(
        service.updateNetwork(
          'net-1',
          { ipAddress: '192.168.1.99' },
          'admin-uuid',
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should not throw ConflictException when updating with bare equivalent of its own existing IP', async () => {
      mockPrisma.allowedNetwork.findUnique.mockResolvedValueOnce({
        networkId: 'net-1',
        networkName: 'Current Network',
        ipAddress: '192.168.1.50/32',
      }); // initial find

      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          allowedNetwork: {
            update: jest.fn().mockImplementation((args: any) => ({
              networkId: 'net-1',
              networkName: 'Current Network',
              ...args.data,
              createdAt: null,
              updatedAt: null,
            })),
          },
          auditLog: { create: jest.fn() },
        }),
      );
      mockRedis.del.mockResolvedValue(1);

      const result = await service.updateNetwork(
        'net-1',
        { ipAddress: '192.168.1.50' },
        'admin-uuid',
      );

      // Conflict query should not be called because normalizedIp === existing.ipAddress
      expect(mockPrisma.allowedNetwork.findUnique).toHaveBeenCalledTimes(1);
      expect(result.ipAddress).toBe('192.168.1.50/32');
    });
  });

  // ── deleteNetwork ───────────────────────────────────────────────────────────

  describe('deleteNetwork', () => {
    it('should delete and invalidate cache', async () => {
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue({
        networkId: 'net-1',
        networkName: 'Test',
        ipAddress: '10.0.0.0/8',
      });
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({
          allowedNetwork: { delete: jest.fn() },
          auditLog: { create: jest.fn() },
        }),
      );
      mockRedis.del.mockResolvedValue(1);

      const result = await service.deleteNetwork('net-1', 'admin-uuid');
      expect(result.deletedNetworkId).toBe('net-1');
      expect(mockRedis.del).toHaveBeenCalled();
    });

    it('should throw NotFoundException when not found', async () => {
      mockPrisma.allowedNetwork.findUnique.mockResolvedValue(null);
      await expect(
        service.deleteNetwork('missing', 'admin-uuid'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ── isIpAllowed (existing logic) ─────────────────────────────────────────────

  describe('isIpAllowed', () => {
    it('should return true when IP is in allowed CIDR', async () => {
      mockRedis.get.mockResolvedValue(null);
      mockPrisma.allowedNetwork.findMany.mockResolvedValue([
        { ipAddress: '172.16.0.0/12' },
      ]);
      mockRedis.set.mockResolvedValue('OK');

      const result = await service.isIpAllowed('172.20.0.5');
      expect(result).toBe(true);
    });

    it('should return false when IP is not in any allowed CIDR', async () => {
      mockRedis.get.mockResolvedValue(JSON.stringify(['10.0.0.0/8']));

      const result = await service.isIpAllowed('192.168.1.1');
      expect(result).toBe(false);
    });
  });
});
