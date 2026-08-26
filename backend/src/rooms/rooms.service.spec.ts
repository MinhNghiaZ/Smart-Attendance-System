import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { GeofencingService } from '../geofencing/geofencing.service';
import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';

const mockPrisma = {
  room: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  sectionSchedule: {
    count: jest.fn(),
  },
  auditLog: {
    create: jest.fn(),
  },
  $queryRaw: jest.fn(),
  $executeRaw: jest.fn(),
  $transaction: jest.fn(),
};

const mockGeofencing = {
  invalidateRoomCache: jest.fn(),
};

describe('RoomsService', () => {
  let service: RoomsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: GeofencingService, useValue: mockGeofencing },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
    jest.clearAllMocks();
  });

  // ── createRoom ──────────────────────────────────────────────────────────────

  describe('createRoom', () => {
    const dto: CreateRoomDto = {
      room: 'B4-101',
      building: 'Building B4',
      floor: 1,
      latitude: 10.762622,
      longitude: 106.660172,
      radius: 50,
      isActive: true,
    };

    const rawRow = {
      room_id: 'uuid-room-1',
      room: 'B4-101',
      building: 'Building B4',
      floor: 1,
      radius: 50,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date(),
      latitude: 10.762622,
      longitude: 106.660172,
    };

    it('should create a room and return RoomResponseDto', async () => {
      mockPrisma.room.findUnique.mockResolvedValue(null);
      mockPrisma.$queryRaw.mockResolvedValue([rawRow]);
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.createRoom(dto, 'admin-uuid');

      expect(result.room).toBe('B4-101');
      expect(result.latitude).toBe(10.762622);
      expect(result.longitude).toBe(106.660172);
      expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('should throw ConflictException if room code already exists', async () => {
      mockPrisma.room.findUnique.mockResolvedValue({
        roomId: 'existing-id',
        room: 'B4-101',
      });

      await expect(service.createRoom(dto, 'admin-uuid')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  // ── listRooms ───────────────────────────────────────────────────────────────

  describe('listRooms', () => {
    it('should return paginated rooms with schedulesCount', async () => {
      mockPrisma.room.count = jest.fn().mockResolvedValue(1);
      mockPrisma.$queryRaw.mockResolvedValue([
        {
          room_id: 'uuid-1',
          room: 'B4-101',
          building: 'B4',
          floor: 1,
          radius: 50,
          is_active: true,
          created_at: null,
          updated_at: null,
          latitude: 10.76,
          longitude: 106.66,
          schedules_count: 3,
        },
      ]);

      const result = await service.listRooms({});
      expect(result.data).toHaveLength(1);
      expect(result.data[0].schedulesCount).toBe(3);
      expect(result.meta.total).toBe(1);
    });
  });

  // ── getRoomById ──────────────────────────────────────────────────────────────

  describe('getRoomById', () => {
    it('should return RoomResponseDto when room exists', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([
        {
          room_id: 'uuid-1',
          room: 'B4-101',
          building: 'B4',
          floor: 1,
          radius: 50,
          is_active: true,
          created_at: null,
          updated_at: null,
          latitude: 10.76,
          longitude: 106.66,
        },
      ]);

      const result = await service.getRoomById('uuid-1');
      expect(result.roomId).toBe('uuid-1');
    });

    it('should throw NotFoundException when room does not exist', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([]);
      await expect(service.getRoomById('missing-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ── deleteRoom ───────────────────────────────────────────────────────────────

  describe('deleteRoom', () => {
    it('should throw ConflictException when room has section schedules', async () => {
      mockPrisma.room.findUnique.mockResolvedValue({
        roomId: 'uuid-1',
        room: 'B4-101',
      });
      mockPrisma.sectionSchedule.count.mockResolvedValue(3);

      await expect(service.deleteRoom('uuid-1', 'admin-uuid')).rejects.toThrow(
        ConflictException,
      );
    });

    it('should delete room and invalidate cache when no schedules', async () => {
      mockPrisma.room.findUnique.mockResolvedValue({
        roomId: 'uuid-1',
        room: 'B4-101',
      });
      mockPrisma.sectionSchedule.count.mockResolvedValue(0);
      mockPrisma.$transaction.mockImplementation((fn: any) =>
        fn({ room: { delete: jest.fn() }, auditLog: { create: jest.fn() } }),
      );

      const result = await service.deleteRoom('uuid-1', 'admin-uuid');
      expect(result.deletedRoomId).toBe('uuid-1');
      expect(mockGeofencing.invalidateRoomCache).toHaveBeenCalledWith('uuid-1');
    });

    it('should throw NotFoundException when room does not exist', async () => {
      mockPrisma.room.findUnique.mockResolvedValue(null);
      await expect(service.deleteRoom('missing', 'admin-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
