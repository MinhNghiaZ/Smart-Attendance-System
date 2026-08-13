import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/**
 * UpdateSemesterStatusDto — body for PATCH /semesters/:id/status (Admin).
 *
 * Setting isActive = true atomically deactivates all other semesters in the same transaction.
 */
export class UpdateSemesterStatusDto {
  @ApiProperty({
    example: true,
    description:
      'Set true to activate this semester (deactivates all others). Set false to close it.',
  })
  @IsBoolean()
  isActive!: boolean;
}
