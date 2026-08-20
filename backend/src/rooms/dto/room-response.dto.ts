import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Response shapes for /rooms endpoints.
 */

export class RoomResponseDto {
  readonly roomId: string;
  readonly room: string;
  readonly building: string;
  readonly floor: number;
  readonly latitude: number;
  readonly longitude: number;
  readonly radius: number;
  readonly isActive: boolean;
  readonly schedulesCount?: number;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;

  constructor(data: RoomResponseDto) {
    Object.assign(this, data);
  }
}

export class PaginationMetaDto {
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export class PaginatedRoomResponseDto {
  readonly data: RoomResponseDto[];
  readonly meta: PaginationMetaDto;

  constructor(data: RoomResponseDto[], meta: PaginationMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}

export class DeleteRoomResponseDto {
  readonly message: string;
  readonly deletedRoomId: string;
}
