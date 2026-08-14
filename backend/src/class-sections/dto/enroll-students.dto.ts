import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator';

/**
 * DTO for POST /class-sections/:id/enrollments — batch enroll students.
 *
 * All studentIds must reference active users with role 'student'.
 * Already-enrolled students are silently skipped (idempotent).
 * Maximum 200 students per request to avoid excessive transaction size.
 */
export class BatchEnrollStudentsDto {
  @ApiProperty({
    description: 'Array of student user UUIDs to enroll. Max 200 per request.',
    type: [String],
    example: ['018f1234-0000-7000-8000-000000000001'],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  studentIds!: string[];
}
