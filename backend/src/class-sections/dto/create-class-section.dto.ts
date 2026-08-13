import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

/**
 * CreateClassSectionDto — validated request body for POST /class-sections (Admin).
 *
 * All three FK references are resolved and validated server-side:
 *   - subjectId  → must exist and isActive = true
 *   - semesterId → must exist
 *   - lecturerId → must exist, isActive = true, and have role 'lecturer'
 */
export class CreateClassSectionDto {
  @ApiProperty({
    example: '018f1234-0000-7000-8000-000000000001',
    description: 'UUID of the subject this section belongs to (must be active)',
  })
  @IsUUID()
  @IsNotEmpty()
  subjectId!: string;

  @ApiProperty({
    example: '018f1234-0000-7000-8000-000000000002',
    description: 'UUID of the semester this section belongs to',
  })
  @IsUUID()
  @IsNotEmpty()
  semesterId!: string;

  @ApiProperty({
    example: '018f1234-0000-7000-8000-000000000003',
    description: 'UUID of the user (lecturer role) assigned to this section',
  })
  @IsUUID()
  @IsNotEmpty()
  lecturerId!: string;
}
