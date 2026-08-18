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
