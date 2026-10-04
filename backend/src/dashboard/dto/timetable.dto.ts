import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';

// ── Timetable response types ────────────────────────────────────────────────

export class TimetableScheduleDto {
  @ApiProperty() scheduleId!: string;
  @ApiProperty() sectionId!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty() roomId!: string;
  @ApiProperty() roomCode!: string;
  @ApiProperty() building!: string;
  @ApiProperty() dayOfWeek!: string;
  @ApiProperty({ description: 'HH:mm' }) startTime!: string;
  @ApiProperty({ description: 'HH:mm' }) endTime!: string;
  @ApiProperty({ description: 'ISO date string' }) startDate!: string;
  @ApiProperty({ description: 'ISO date string' }) endDate!: string;
  @ApiProperty() enrollmentCount!: number;
  @ApiProperty() semesterName!: string;
  @ApiProperty() semesterCode!: string | null;
}

export class TimetableSessionDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() scheduleId!: string;
  @ApiProperty() sectionId!: string;
  @ApiProperty() courseCode!: string;
  @ApiProperty() courseName!: string;
  @ApiProperty() roomCode!: string;
  @ApiProperty() building!: string;
  @ApiProperty({ description: 'ISO date string' }) sessionDate!: string;
  @ApiProperty({ description: 'HH:mm' }) startTime!: string;
  @ApiProperty({ description: 'HH:mm' }) endTime!: string;
  @ApiProperty({
    enum: ['scheduled', 'ongoing', 'completed', 'cancelled'],
  })
  effectiveStatus!: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  @ApiProperty() isOverride!: boolean; // true if this session has custom room/time
  @ApiPropertyOptional({
    description: 'Custom room for this session (if override)',
  })
  overrideRoomCode?: string;
  @ApiPropertyOptional({ description: 'Custom room building (if override)' })
  overrideBuilding?: string;
}

// ── Session reschedule DTO ──────────────────────────────────────────────────

export class RescheduleSessionDto {
  @ApiProperty({ description: 'New session date (YYYY-MM-DD)' })
  @IsDateString()
  newDate!: string;

  @ApiPropertyOptional({ description: 'New room UUID (optional)' })
  @IsUUID()
  @IsOptional()
  newRoomId?: string;

  @ApiPropertyOptional({ description: 'New start time HH:mm (optional)' })
  @IsString()
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  newStartTime?: string;

  @ApiPropertyOptional({ description: 'New end time HH:mm (optional)' })
  @IsString()
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  newEndTime?: string;

  @ApiPropertyOptional({ description: 'Reason for reschedule' })
  @IsString()
  @IsOptional()
  reason?: string;
}

// ── Session cancel DTO ─────────────────────────────────────────────────────

export class CancelSessionDto {
  @ApiPropertyOptional({ description: 'Reason for cancellation' })
  @IsString()
  @IsOptional()
  reason?: string;
}

// ── Make-up session DTO ────────────────────────────────────────────────────

export class CreateMakeUpSessionDto {
  @ApiProperty({ description: 'Section UUID this make-up belongs to' })
  @IsUUID()
  sectionId!: string;

  @ApiProperty({ description: 'Make-up date (YYYY-MM-DD)' })
  @IsDateString()
  makeUpDate!: string;

  @ApiProperty({ description: 'Room UUID' })
  @IsUUID()
  roomId!: string;

  @ApiProperty({ description: 'Start time HH:mm' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime!: string;

  @ApiProperty({ description: 'End time HH:mm' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime!: string;

  @ApiPropertyOptional({ description: 'Reason / note' })
  @IsString()
  @IsOptional()
  reason?: string;
}

// ── Timetable query DTO ────────────────────────────────────────────────────

export class TimetableQueryDto {
  @ApiPropertyOptional({
    description: 'Semester UUID filter. Defaults to the active semester.',
  })
  @IsUUID()
  @IsOptional()
  semesterId?: string;

  @ApiPropertyOptional({
    description:
      'ISO week start date (Monday) for session view, e.g. 2025-09-01',
  })
  @IsDateString()
  @IsOptional()
  weekStart?: string;
}
