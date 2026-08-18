import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, ValidateIf } from 'class-validator';

/**
 * UpdateSessionControlsDto — used for PATCH /attendance/sessions/:sessionId/controls.
 *
 * At least one field must be provided. All three fields are individually optional,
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
}

export class SessionControlsResponseDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() networkValidationEnabled!: boolean;
  @ApiProperty() gpsValidationEnabled!: boolean;
  @ApiProperty() faceValidationEnabled!: boolean;
  @ApiProperty({ enum: ['scheduled', 'ongoing', 'completed', 'cancelled'] })
  sessionStatus!: string;
  @ApiProperty({ description: 'ISO 8601' }) updatedAt!: string;
}
