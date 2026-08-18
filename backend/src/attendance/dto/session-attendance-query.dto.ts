import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Query parameters for GET /attendance/sessions/:sessionId.
 */
export class SessionAttendanceQueryDto {
  @ApiPropertyOptional({
    example: 'Nguyen',
    description:
      'Filter students by full name or username (MSSV), case-insensitive',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    example: 'present',
    description: 'Filter by attendance status',
    enum: ['present', 'late', 'absent', 'excused', 'pending'],
  })
  @IsOptional()
  @IsIn(['present', 'late', 'absent', 'excused', 'pending'])
  status?: 'present' | 'late' | 'absent' | 'excused' | 'pending';
}
