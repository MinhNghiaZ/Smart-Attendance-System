import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * CreateSubjectDto — validated request body for POST /subjects (Admin).
 *
 * credit must be > 0 (enforced both here and via DB CHECK constraint).
 */
export class CreateSubjectDto {
  @ApiProperty({
    example: 'CS101',
    description: 'Unique subject code (e.g. "CS101")',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  code!: string;

  @ApiProperty({
    example: 'Introduction to Programming',
    description: 'Subject name',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name!: string;

  @ApiProperty({
    example: 3,
    description: 'Number of credit units (must be > 0)',
  })
  @IsInt()
  @Min(1, { message: 'credit must be greater than 0' })
  credit!: number;

  @ApiPropertyOptional({
    example: 'Covers basic programming concepts using Python.',
    description: 'Optional description',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether the subject is active (default: true)',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}
