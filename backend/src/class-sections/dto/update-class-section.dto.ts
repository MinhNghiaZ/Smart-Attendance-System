import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

/**
 * UpdateClassSectionDto — validated request body for PATCH /class-sections/:id.
 *
 * All fields are optional.
 * Lecturer role: may NOT update lecturerId (enforced in service layer).
 * Admin role: may update any field.
 */
export class UpdateClassSectionDto {
  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000001',
    description: 'New subject UUID (Admin only — must exist and be active)',
  })
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000002',
    description: 'New semester UUID (Admin only — must exist)',
  })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000003',
    description:
      'New lecturer UUID (Admin only — must exist, be active, and have role "lecturer"). ' +
      'Changing the lecturer triggers re-validation of all existing schedules for this section.',
  })
  @IsOptional()
  @IsUUID()
  lecturerId?: string;

  @ApiPropertyOptional({
    example: 10,
    description:
      'Default minutes before session startTime that the check-in gate opens (0 - 60).',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  earlyBufferMinutes?: number;

  @ApiPropertyOptional({
    example: 15,
    description:
      'Default minutes after startTime still counted as on-time present (0 - 180).',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  gracePeriodMinutes?: number;

  @ApiPropertyOptional({
    example: 30,
    description:
      'Default minutes after startTime beyond which check-in is late; gate closes after this (0 - 180).',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(180)
  maxLateMinutes?: number;
}
