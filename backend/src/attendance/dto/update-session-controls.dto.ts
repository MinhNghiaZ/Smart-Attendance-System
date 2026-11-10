import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * UpdateSessionControlsDto — used for PATCH /attendance/sessions/:sessionId/controls.
 *
 * At least one field must be provided. All fields are individually optional,
 * but sending an empty body returns 400 Bad Request (enforced in the service).
 *
 * Changing these flags only affects future check-in submissions queued via BullMQ.
 * Previously completed attendance records remain immutable.
 */
export class UpdateSessionControlsDto {
  @ApiPropertyOptional({
    description:
      'Toggle face recognition validation for new check-in submissions.',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  faceValidationEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Toggle GPS geofencing validation for new check-in submissions.',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  gpsValidationEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Toggle campus network (IP whitelist) validation for new check-in submissions.',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  networkValidationEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Minutes before session startTime that the check-in gate opens (0 - 60).',
    example: 10,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  earlyBufferMinutes?: number;

  @ApiPropertyOptional({
    description:
      'Minutes after startTime still counted as on-time present (0 - 180).',
    example: 15,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  gracePeriodMinutes?: number;

  @ApiPropertyOptional({
    description:
      'Minutes after startTime beyond which check-in is late; gate closes after this (0 - 180).',
    example: 30,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  maxLateMinutes?: number;
}

export class SessionControlsResponseDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() networkValidationEnabled!: boolean;
  @ApiProperty() gpsValidationEnabled!: boolean;
  @ApiProperty() faceValidationEnabled!: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true })
  earlyBufferMinutes?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true })
  gracePeriodMinutes?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true })
  maxLateMinutes?: number | null;
  @ApiProperty({ enum: ['scheduled', 'ongoing', 'completed', 'cancelled'] })
  sessionStatus!: string;
  @ApiProperty({ description: 'ISO 8601' }) updatedAt!: string;
}
