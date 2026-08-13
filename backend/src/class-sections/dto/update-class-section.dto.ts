import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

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
}
