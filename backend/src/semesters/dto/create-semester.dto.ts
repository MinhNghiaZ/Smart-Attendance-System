import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

/**
 * CreateSemesterDto — validated request body for POST /semesters (Admin).
 *
 * semesterEndDate > semesterStartDate is enforced at the service layer.
 * The DB also has a CHECK constraint as a safety net.
 */
export class CreateSemesterDto {
  @ApiPropertyOptional({
    example: 'HK1-2025-2026',
    description:
      'Optional unique semester code. Auto-derived from semesterName if omitted.',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  code?: string;

  @ApiProperty({
    example: 'Học Kỳ 1 - 2025-2026',
    description: 'Human-readable semester name (must be unique)',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  semesterName!: string;

  @ApiProperty({
    example: '2025-09-01',
    description: 'Semester start date (ISO 8601 date string)',
  })
  @IsDateString()
  semesterStartDate!: string;

  @ApiProperty({
    example: '2026-01-15',
    description:
      'Semester end date (ISO 8601 date string). Must be after semesterStartDate.',
  })
  @IsDateString()
  semesterEndDate!: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Whether this semester is currently active (default: false)',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = false;
}
