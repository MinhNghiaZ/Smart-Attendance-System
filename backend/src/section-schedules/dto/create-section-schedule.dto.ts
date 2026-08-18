import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { DayOfWeek } from '../../generated/prisma/client';

/**
 * CreateSectionScheduleDto — validated request body for POST /section-schedules.
 *
 * Security note: `lecturerId` is intentionally absent from this DTO.
 * The service MUST resolve the lecturerId server-side from class_section.lecturerId
 * via the provided sectionId. It is never accepted or trusted from client input.
 *
 * Time format: HH:mm (24-hour, e.g. "07:30"). Times are stored as PostgreSQL TIME columns.
 * Date format: ISO 8601 date string (e.g. "2026-02-01"). Stored as PostgreSQL DATE columns.
 */
export class CreateSectionScheduleDto {
  @ApiProperty({
    example: '018f1234-0000-7000-8000-000000000001',
    description: 'UUID of the class section this schedule belongs to',
  })
  @IsUUID()
  @IsNotEmpty()
  sectionId!: string;

  @ApiProperty({
    example: '018f1234-0000-7000-8000-000000000002',
    description: 'UUID of the room (must be active)',
  })
  @IsUUID()
  @IsNotEmpty()
  roomId!: string;

  @ApiProperty({
    enum: DayOfWeek,
    example: DayOfWeek.Monday,
    description: 'Day of week for this recurring schedule slot',
  })
  @IsEnum(DayOfWeek)
  dayOfWeek!: DayOfWeek;

  @ApiProperty({
    example: '07:30',
    description: 'Start time in HH:mm (24-hour) format (must be < endTime)',
  })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'startTime must be in HH:mm format (e.g. 07:30)',
  })
  startTime!: string;

  @ApiProperty({
    example: '09:30',
    description: 'End time in HH:mm (24-hour) format (must be > startTime)',
  })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'endTime must be in HH:mm format (e.g. 09:30)',
  })
  endTime!: string;

  @ApiProperty({
    example: '2026-02-01',
    description: 'Start date (ISO 8601). Must be >= semester start date.',
  })
  @IsISO8601({ strict: true })
  startDate!: string;

  @ApiProperty({
    example: '2026-06-15',
    description:
      'End date (ISO 8601). Must be >= startDate and <= semester end date.',
  })
  @IsISO8601({ strict: true })
  endDate!: string;
}
