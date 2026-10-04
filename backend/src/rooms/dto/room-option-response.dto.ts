import { ApiProperty } from '@nestjs/swagger';

/**
 * Minimal room information exposed to lecturers for schedule selection.
 * Coordinates and radius are intentionally excluded — lecturers must never
 * receive geofence data (server-side only per security plan).
 */
export class RoomOptionDto {
  @ApiProperty({ description: 'Room UUID' })
  roomId!: string;

  @ApiProperty({ description: 'Human-readable room code, e.g. "B4-101"' })
  room!: string;

  @ApiProperty({ description: 'Building name' })
  building!: string;

  @ApiProperty({ description: 'Floor number' })
  floor!: number;
}
