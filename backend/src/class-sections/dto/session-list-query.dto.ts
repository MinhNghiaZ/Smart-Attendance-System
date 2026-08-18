import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

/**
 * Query parameters for GET /class-sections/:id/sessions.
 */
export class SessionListQueryDto {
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
    example: 20,
    description: 'Items per page (max 100)',
    default: 20,
  })
  @IsOptional()
  @Transform(({ value }) => parseInt(value as string, 10))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({
    example: 'scheduled',
    description: 'Filter by session status',
    enum: ['scheduled', 'ongoing', 'completed', 'cancelled'],
  })
  @IsOptional()
  @IsIn(['scheduled', 'ongoing', 'completed', 'cancelled'])
  status?: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';

  @ApiPropertyOptional({
    example: '2025-01-01',
    description: 'Filter sessions on or after this date (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({
    example: '2025-12-31',
    description: 'Filter sessions on or before this date (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
