import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * ClassSectionQueryDto — validated query parameters for GET /class-sections.
 *
 * Role-based filter overrides (enforced in service, not here):
 *   - Lecturer:  where.lecturerId is forced to req.user.sub — query param ignored.
 *   - Student:   where is filtered to enrolled sections only — query params ignored.
 *   - Admin:     all query params respected.
 */
export class ClassSectionQueryDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Page number (1-based)',
    default: 1,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value as string, 10))
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    example: 10,
    description: 'Items per page (max 100)',
    default: 10,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value as string, 10))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000002',
    description: 'Filter by semester UUID',
  })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000001',
    description: 'Filter by subject UUID',
  })
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000003',
    description:
      'Filter by lecturer UUID (Admin only — ignored for lecturer/student roles)',
  })
  @IsOptional()
  @IsUUID()
  lecturerId?: string;

  @ApiPropertyOptional({
    example: '018f1234-0000-7000-8000-000000000004',
    description:
      'Filter by student UUID (Admin only — ignored for lecturer/student roles)',
  })
  @IsOptional()
  @IsUUID()
  studentId?: string;

  @ApiPropertyOptional({
    example: 'CS101',
    description: 'Search by subject code or name (case-insensitive)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    example: 'createdAt',
    description: 'Sort field',
    default: 'createdAt',
  })
  @IsOptional()
  @IsIn(['createdAt', 'updatedAt'])
  sortBy?: 'createdAt' | 'updatedAt' = 'createdAt';

  @ApiPropertyOptional({
    example: 'desc',
    description: 'Sort direction',
    default: 'desc',
  })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';
}
