import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * CreateRoomDto — validated request body for POST /rooms (Admin).
 *
 * The `room` field is the human-readable unique code (e.g. "B4-101").
 * Coordinates are accepted as latitude/longitude floats and converted to
 * PostGIS geography via ST_SetSRID(ST_MakePoint(lng, lat), 4326).
 */
export class CreateRoomDto {
  @ApiProperty({
    example: 'B4-101',
    description:
      'Unique room code / identifier (e.g. "B4-101"). Must match format: BUILDING-ROOM.',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  @Matches(/^[A-Za-z0-9]+-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/, {
    message:
      'room must be in building-prefixed format, e.g. "B4-101" or "LAB-CS1"',
  })
  room!: string;

  @ApiProperty({ example: 'Building B4', description: 'Building name' })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  building!: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Floor number (default: 1)',
    default: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  floor?: number = 1;

  @ApiProperty({
    example: 10.762622,
    description: 'Room latitude in WGS-84 decimal degrees (−90..90)',
  })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({
    example: 106.660172,
    description: 'Room longitude in WGS-84 decimal degrees (−180..180)',
  })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({
    example: 50,
    description: 'Geofencing radius in metres (must be > 0, default: 50)',
    default: 50,
  })
  @IsOptional()
  @IsInt()
  @Min(1, { message: 'radius must be greater than 0' })
  radius?: number = 50;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether the room is active (default: true)',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}
