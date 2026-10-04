import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { GeofencingService } from '../geofencing/geofencing.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { RoomQueryDto } from './dto/room-query.dto';
import {
  DeleteRoomResponseDto,
  PaginatedRoomResponseDto,
  PaginationMetaDto,
  RoomResponseDto,
} from './dto/room-response.dto';
import { RoomOptionDto } from './dto/room-option-response.dto';

/**
 * Raw DB row returned by PostGIS $queryRaw for room reads.
 */
interface RoomRawRow {
  room_id: string;
  room: string;
  building: string;
  floor: number;
  radius: number;
  is_active: boolean;
  created_at: Date | null;
  updated_at: Date | null;
  latitude: number;
  longitude: number;
  schedules_count?: number;
}

/**
 * RoomsService — Admin CRUD for room management with PostGIS spatial support.
 *
 * Key decisions:
 *  - All INSERT/UPDATE/SELECT touching `location` (geography) use $executeRaw / $queryRaw
 *    because Prisma Client cannot serialise the Unsupported("geography(Point,4326)") column.
 *  - On any write that changes location or radius, GeofencingService.invalidateRoomCache(id)
 *    is called to purge the Redis geo cache, ensuring the next check-in re-reads from DB.
 *  - DELETE is pre-checked against section_schedule to return 409 instead of a raw DB error.
 */
@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly geofencing: GeofencingService,
  ) {}

  // ── Create Room ────────────────────────────────────────────────────────────

  /**
   * Insert a new room row using a raw SQL INSERT (required for PostGIS geography).
   */
  async createRoom(
    dto: CreateRoomDto,
    adminId: string,
  ): Promise<RoomResponseDto> {
    const floor = dto.floor ?? 1;
    const radius = dto.radius ?? 50;
    const isActive = dto.isActive ?? true;

    // Unique check on room code — return 409 to match the error pattern
    const existing = await this.prisma.room.findUnique({
      where: { room: dto.room },
    });
    if (existing) {
      throw new ConflictException(
        `A room with code '${dto.room}' already exists.`,
      );
    }

    const rows = await this.prisma.$queryRaw<RoomRawRow[]>`
      INSERT INTO room (room_id, room, building, floor, radius, is_active, created_by, updated_by, location)
      VALUES (
        uuidv7(),
        ${dto.room},
        ${dto.building},
        ${floor},
        ${radius},
        ${isActive},
        ${adminId}::uuid,
        ${adminId}::uuid,
        ST_SetSRID(ST_MakePoint(${dto.longitude}, ${dto.latitude}), 4326)::geography
      )
      RETURNING
        room_id,
        room,
        building,
        floor,
        radius,
        is_active,
        created_at,
        updated_at,
        ST_Y(location::geometry) AS latitude,
        ST_X(location::geometry) AS longitude
    `;

    const row = rows[0];

    // Audit log
    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: 'ROOM_CREATE',
        status: 'success',
        payloadDetails: {
          roomId: row.room_id,
          roomCode: dto.room,
          building: dto.building,
        },
      },
    });

    this.logger.log(
      `Admin ${adminId} created room ${row.room_id} (${dto.room})`,
    );
    return this.mapRow(row);
  }

  // ── List Rooms (Paginated) ─────────────────────────────────────────────────

  async listRooms(query: RoomQueryDto): Promise<PaginatedRoomResponseDto> {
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
        { room: { contains: query.search, mode: 'insensitive' } },
        { building: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    // Use Prisma for count (no geography involved)
    const count = await this.prisma.room.count({ where });

    // Map sortBy to SQL column name
    const sortColumn =
      sortBy === 'room'
        ? 'r.room'
        : sortBy === 'building'
          ? 'r.building'
          : 'r.created_at';
    const sortDir = sortOrder === 'asc' ? 'ASC' : 'DESC';

    // Build dynamic WHERE conditions as parameters
    const isActiveFilter = query.isActive;
    const searchTerm = query.search ? `%${query.search}%` : null;

    const rawRooms = await this.prisma.$queryRaw<RoomRawRow[]>(Prisma.sql`
      SELECT
        r.room_id,
        r.room,
        r.building,
        r.floor,
        r.radius,
        r.is_active,
        r.created_at,
        r.updated_at,
        ST_Y(r.location::geometry) AS latitude,
        ST_X(r.location::geometry) AS longitude,
        COUNT(ss.schedule_id)::int AS schedules_count
      FROM room r
      LEFT JOIN section_schedule ss ON ss.room_id = r.room_id
      WHERE
        (${isActiveFilter === undefined} OR r.is_active = ${isActiveFilter ?? null}::boolean)
        AND (
          ${searchTerm === null} OR
          r.room ILIKE ${searchTerm ?? ''}
          OR r.building ILIKE ${searchTerm ?? ''}
        )
      GROUP BY
        r.room_id,
        r.room,
        r.building,
        r.floor,
        r.radius,
        r.is_active,
        r.created_at,
        r.updated_at,
        r.location
      ORDER BY ${Prisma.raw(sortColumn)} ${Prisma.raw(sortDir)}
      LIMIT ${limit} OFFSET ${skip}
    `);

    const data = rawRooms.map((r) => this.mapRow(r));
    const meta: PaginationMetaDto = {
      total: count,
      page,
      limit,
      totalPages: Math.ceil(count / limit),
    };

    return new PaginatedRoomResponseDto(data, meta);
  }

  // ── Get Room by ID ─────────────────────────────────────────────────────────

  async getRoomById(roomId: string): Promise<RoomResponseDto> {
    const rows = await this.prisma.$queryRaw<RoomRawRow[]>`
      SELECT
        r.room_id,
        r.room,
        r.building,
        r.floor,
        r.radius,
        r.is_active,
        r.created_at,
        r.updated_at,
        ST_Y(r.location::geometry) AS latitude,
        ST_X(r.location::geometry) AS longitude,
        COUNT(ss.schedule_id)::int AS schedules_count
      FROM room r
      LEFT JOIN section_schedule ss ON ss.room_id = r.room_id
      WHERE r.room_id = ${roomId}::uuid
      GROUP BY
        r.room_id,
        r.room,
        r.building,
        r.floor,
        r.radius,
        r.is_active,
        r.created_at,
        r.updated_at,
        r.location
    `;

    if (rows.length === 0) {
      throw new NotFoundException(`Room ${roomId} not found.`);
    }

    return this.mapRow(rows[0]);
  }

  // ── Update Room ────────────────────────────────────────────────────────────

  async updateRoom(
    roomId: string,
    dto: UpdateRoomDto,
    adminId: string,
  ): Promise<RoomResponseDto> {
    // Verify room exists
    const existing = await this.prisma.$queryRaw<{ room_id: string }[]>`
      SELECT room_id FROM room WHERE room_id = ${roomId}::uuid
    `;
    if (existing.length === 0) {
      throw new NotFoundException(`Room ${roomId} not found.`);
    }

    // Check unique code conflict (if changing code)
    if (dto.room !== undefined) {
      const codeConflict = await this.prisma.room.findFirst({
        where: { room: dto.room, NOT: { roomId } },
      });
      if (codeConflict) {
        throw new ConflictException(
          `A room with code '${dto.room}' already exists.`,
        );
      }
    }

    const hasLocationUpdate =
      dto.latitude !== undefined || dto.longitude !== undefined;

    if (hasLocationUpdate) {
      // Must use raw SQL when updating geography
      await this.prisma.$executeRaw`
        UPDATE room
        SET
          room        = COALESCE(${dto.room ?? null}, room),
          building    = COALESCE(${dto.building ?? null}, building),
          floor       = COALESCE(${dto.floor ?? null}::int, floor),
          radius      = COALESCE(${dto.radius ?? null}::int, radius),
          is_active   = COALESCE(${dto.isActive ?? null}::boolean, is_active),
          updated_by  = ${adminId}::uuid,
          updated_at  = NOW(),
          location    = CASE
            WHEN ${dto.latitude ?? null}::float8 IS NOT NULL AND ${dto.longitude ?? null}::float8 IS NOT NULL
            THEN ST_SetSRID(ST_MakePoint(${dto.longitude ?? null}, ${dto.latitude ?? null}), 4326)::geography
            ELSE location
          END
        WHERE room_id = ${roomId}::uuid
      `;
    } else {
      // Standard Prisma update (no geography column touched)
      await this.prisma.room.update({
        where: { roomId },
        data: {
          ...(dto.room !== undefined && { room: dto.room }),
          ...(dto.building !== undefined && { building: dto.building }),
          ...(dto.floor !== undefined && { floor: dto.floor }),
          ...(dto.radius !== undefined && { radius: dto.radius }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          updatedBy: adminId,
        },
      });
    }

    // Evict geo cache — location or radius may have changed
    await this.geofencing.invalidateRoomCache(roomId);

    // Audit log
    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        actionType: 'ROOM_UPDATE',
        status: 'success',
        payloadDetails: {
          roomId,
          updatedFields: Object.keys(dto).filter(
            (k) => (dto as any)[k] !== undefined,
          ),
        },
      },
    });

    this.logger.log(`Admin ${adminId} updated room ${roomId}`);
    return this.getRoomById(roomId);
  }

  // ── Delete Room ────────────────────────────────────────────────────────────

  async deleteRoom(
    roomId: string,
    adminId: string,
  ): Promise<DeleteRoomResponseDto> {
    const room = await this.prisma.room.findUnique({ where: { roomId } });
    if (!room) {
      throw new NotFoundException(`Room ${roomId} not found.`);
    }

    // Pre-check: section_schedule references (onDelete: Restrict)
    const scheduleCount = await this.prisma.sectionSchedule.count({
      where: { roomId },
    });
    if (scheduleCount > 0) {
      throw new ConflictException(
        `Cannot delete room '${room.room}' — it is referenced by ${scheduleCount} section schedule(s). ` +
          `Deactivate the room (isActive=false) instead.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.room.delete({ where: { roomId } });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'ROOM_DELETE',
          status: 'success',
          payloadDetails: { deletedRoomId: roomId, roomCode: room.room },
        },
      });
    });

    // Evict geo cache
    await this.geofencing.invalidateRoomCache(roomId);

    this.logger.log(`Admin ${adminId} deleted room ${roomId} (${room.room})`);
    return { message: 'Room permanently deleted.', deletedRoomId: roomId };
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  private mapRow(row: RoomRawRow): RoomResponseDto {
    return new RoomResponseDto({
      roomId: row.room_id,
      room: row.room,
      building: row.building,
      floor: Number(row.floor),
      radius: Number(row.radius),
      isActive: Boolean(row.is_active),
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      schedulesCount:
        row.schedules_count !== undefined ? Number(row.schedules_count) : 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  // ── List Active Rooms for Lecturer (no coordinates) ────────────────────────

  /**
   * Returns a lightweight list of active rooms for the lecturer schedule UI.
   * Coordinates and radius are NOT included — they are server-side secrets.
   */
  async listActiveRoomsForLecturer(): Promise<RoomOptionDto[]> {
    const rooms = await this.prisma.room.findMany({
      where: { isActive: true },
      select: { roomId: true, room: true, building: true, floor: true },
      orderBy: [{ building: 'asc' }, { room: 'asc' }],
    });
    return rooms.map((r) => ({
      roomId: r.roomId,
      room: r.room,
      building: r.building,
      floor: r.floor,
    }));
  }
}
