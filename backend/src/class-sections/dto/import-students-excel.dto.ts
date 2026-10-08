import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Status of an individual student row during/after import processing.
 *
 * created:  New user, student profile, and enrollment created (default password '12345678').
 * enrolled: Existing user enrolled in the target class section.
 * skipped:  Existing user already enrolled in the target class section (no change made).
 * failed:   Row could not be processed due to validation or data conflict error.
 */
export type ImportStudentStatus = 'created' | 'enrolled' | 'skipped' | 'failed';

export class ImportStudentDetailDto {
  @ApiProperty({
    description: 'Row number from the source Excel/CSV file',
    example: 12,
  })
  rowNumber!: number;

  @ApiProperty({
    description: 'Student MSSV (username)',
    example: '2200000001',
  })
  mssv!: string;

  @ApiProperty({ description: 'Full student name', example: 'Nguyễn Minh Anh' })
  fullName!: string;

  @ApiProperty({
    description: 'Normalized lowercase student email',
    example: 'student01.demo@eiu.edu.vn',
  })
  email!: string;

  @ApiProperty({
    description: 'Outcome status for this student record',
    enum: ['created', 'enrolled', 'skipped', 'failed'],
    example: 'created',
  })
  status!: ImportStudentStatus;

  @ApiPropertyOptional({
    description: 'Reason for skipped or failed status',
    example: 'Sinh viên đã có trong lớp học phần này',
  })
  reason?: string;
}

export class ImportStudentsSummaryDto {
  @ApiProperty({
    description: 'Total valid student data rows parsed from file',
    example: 65,
  })
  total!: number;

  @ApiProperty({
    description: 'Number of newly created student accounts',
    example: 10,
  })
  created!: number;

  @ApiProperty({
    description: 'Number of existing students newly enrolled',
    example: 50,
  })
  enrolled!: number;

  @ApiProperty({
    description: 'Number of students already in class (skipped)',
    example: 5,
  })
  skipped!: number;

  @ApiProperty({
    description: 'Number of failed rows (invalid or conflicted)',
    example: 0,
  })
  failed!: number;

  @ApiProperty({
    description:
      'Default password assigned to all newly created student accounts',
    example: '12345678',
  })
  defaultPassword!: string;
}

export class ImportStudentsResponseDto {
  @ApiProperty({
    description: 'Indicates overall operation success',
    example: true,
  })
  success!: boolean;

  @ApiProperty({
    description:
      'True if operation was a preview simulation without committing DB changes',
    example: false,
  })
  isDryRun!: boolean;

  @ApiProperty({
    description: 'Target class section UUID',
    example: '018f1234-5678-7000-8000-000000000001',
  })
  sectionId!: string;

  @ApiProperty({ type: ImportStudentsSummaryDto })
  summary!: ImportStudentsSummaryDto;

  @ApiProperty({ type: [ImportStudentDetailDto] })
  details!: ImportStudentDetailDto[];
}
