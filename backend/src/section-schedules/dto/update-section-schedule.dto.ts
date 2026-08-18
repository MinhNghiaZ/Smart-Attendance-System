import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { DayOfWeek } from '../../generated/prisma/client';

/**
 * UpdateSectionScheduleDto — validated request body for PATCH /section-schedules/:id.
 *
 * All fields are optional. `sectionId` cannot be changed after creation.
 * Security note: `lecturerId` is resolved server-side from the existing section — never from input.
 */
export class UpdateSectionScheduleDto {
  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000002',
    description: 'New room UUID (must be active)',
  })
  @IsOptional()
  @IsUUID()
  roomId?: string;

  @ApiPropertyOptional({
    enum: DayOfWeek,
    example: DayOfWeek.Tuesday,
    description: 'New day of week',
  })
  @IsOptional()
  @IsEnum(DayOfWeek)
  dayOfWeek?: DayOfWeek;

  @ApiPropertyOptional({
    example: '09:00',
    description: 'New start time in HH:mm format (must be < endTime)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'startTime must be in HH:mm format (e.g. 09:00)',
  })
  startTime?: string;

  @ApiPropertyOptional({
    example: '11:00',
    description: 'New end time in HH:mm format (must be > startTime)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'endTime must be in HH:mm format (e.g. 11:00)',
  })
  endTime?: string;

  @ApiPropertyOptional({
    example: '2026-03-01',
    description: 'New start date (ISO 8601)',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  startDate?: string;

  @ApiPropertyOptional({
    example: '2026-06-15',
    description: 'New end date (ISO 8601, must be >= startDate)',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  endDate?: string;
}
