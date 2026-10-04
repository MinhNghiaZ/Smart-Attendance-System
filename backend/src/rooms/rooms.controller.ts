import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { RoomQueryDto } from './dto/room-query.dto';
import {
  DeleteRoomResponseDto,
  PaginatedRoomResponseDto,
  RoomResponseDto,
} from './dto/room-response.dto';
import { RoomOptionDto } from './dto/room-option-response.dto';
import { RoomsService } from './rooms.service';

/**
 * RoomsController — Admin Room Management (CRUD).
 *
 * All endpoints require @Roles('admin').
 * POST/PATCH coordinates are stored as PostGIS geography(Point,4326).
 * PATCH/DELETE trigger GeofencingService.invalidateRoomCache() to
 * evict the Redis spatial cache.
 */
@ApiBearerAuth('bearer')
@ApiTags('Admin — Room Management')
@Controller('rooms')
@Roles('admin')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  // ── POST /rooms ──────────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Create a new room',
    description:
      'Creates a room with PostGIS geography coordinates. ' +
      'The room code (room field) must be unique and building-prefixed (e.g. "B4-101").',
  })
  @ApiResponse({
    status: 201,
    description: 'Room created successfully',
    type: RoomResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 409, description: 'Room code already exists' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createRoom(
    @Body() dto: CreateRoomDto,
    @Req() req: Request,
  ): Promise<RoomResponseDto> {
    return this.roomsService.createRoom(dto, req.user!.sub);
  }

  // ── GET /rooms/options ───────────────────────────────────────────────────────

  /**
   * [Lecturer + Admin] Returns a lightweight list of active rooms.
   * Safe for lecturers: coordinates and radius are excluded.
   * Route is declared BEFORE ":id" to prevent route shadowing.
   */
  @ApiOperation({
    summary: '[Lecturer/Admin] List active rooms (no coordinates)',
    description:
      'Lightweight room list for schedule selection dropdowns. ' +
      'Coordinates and radius are intentionally excluded.',
  })
  @ApiResponse({
    status: 200,
    description: 'Active room options',
    type: [RoomOptionDto],
  })
  @Get('options')
  @Roles('admin', 'lecturer')
  async listRoomOptions(): Promise<RoomOptionDto[]> {
    return this.roomsService.listActiveRoomsForLecturer();
  }

  // ── GET /rooms ──────────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] List rooms (paginated, filtered, sorted)',
    description:
      'Returns a paginated list of rooms. Supports search by room code/building, ' +
      'isActive filter, and sort control.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated room list',
    type: PaginatedRoomResponseDto,
  })
  @Get()
  async listRooms(
    @Query() query: RoomQueryDto,
  ): Promise<PaginatedRoomResponseDto> {
    return this.roomsService.listRooms(query);
  }

  // ── GET /rooms/:id ──────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Get room details by ID (includes coordinates)',
  })
  @ApiParam({ name: 'id', description: 'Room UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Room detail with PostGIS coordinates',
    type: RoomResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Room not found' })
  @Get(':id')
  async getRoomById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RoomResponseDto> {
    return this.roomsService.getRoomById(id);
  }

  // ── PATCH /rooms/:id ────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Update room details or coordinates',
    description:
      'Partial update of room fields. If latitude or longitude is provided, ' +
      'updates the PostGIS geography and evicts the Redis geofence cache.',
  })
  @ApiParam({ name: 'id', description: 'Room UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Updated room',
    type: RoomResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Room not found' })
  @ApiResponse({ status: 409, description: 'Room code conflict' })
  @Patch(':id')
  async updateRoom(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoomDto,
    @Req() req: Request,
  ): Promise<RoomResponseDto> {
    return this.roomsService.updateRoom(id, dto, req.user!.sub);
  }

  // ── DELETE /rooms/:id ───────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Delete a room',
    description:
      'Hard-deletes a room. Returns 409 Conflict if referenced by any section_schedule. ' +
      'Evicts the Redis geofence cache on success.',
  })
  @ApiParam({ name: 'id', description: 'Room UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Room deleted',
    type: DeleteRoomResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Room has active section schedules',
  })
  @Delete(':id')
  async deleteRoom(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeleteRoomResponseDto> {
    return this.roomsService.deleteRoom(id, req.user!.sub);
  }
}
