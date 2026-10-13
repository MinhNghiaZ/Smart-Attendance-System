import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StudentAttendanceStatsDto {
  @ApiProperty({ description: 'Total class sessions held for this section' })
  totalSessions!: number;
  @ApiProperty() presentCount!: number;
  @ApiProperty() lateCount!: number;
  @ApiProperty() absentCount!: number;
  @ApiProperty() excusedCount!: number;
  @ApiProperty({
    description:
      'Percentage rounded to 1 decimal place: (present + late) / totalSessions * 100',
  })
  attendanceRate!: number;
}

export class EnrolledStudentItemDto {
  @ApiProperty() enrollmentId!: string;
  @ApiProperty() studentId!: string;
  @ApiProperty({ description: 'Student code / username (MSSV)' }) mssv!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiPropertyOptional({ nullable: true }) avatarUrl!: string | null;
  @ApiProperty({
    description: 'True if the student has a registered face embedding',
  })
  faceRegistered!: boolean;
  @ApiPropertyOptional({ description: 'True if the student account is active' })
  isActive?: boolean;
  @ApiProperty({ description: 'ISO 8601 enrollment timestamp' })
  enrolledAt!: string;
  @ApiProperty({ type: StudentAttendanceStatsDto })
  attendanceStats!: StudentAttendanceStatsDto;
}

export class EnrolledStudentsPaginationMetaDto {
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() totalPages!: number;
}

export class PaginatedEnrolledStudentResponseDto {
  @ApiProperty({ type: [EnrolledStudentItemDto] })
  data!: EnrolledStudentItemDto[];
  @ApiProperty({ type: EnrolledStudentsPaginationMetaDto })
  meta!: EnrolledStudentsPaginationMetaDto;

  constructor(
    data: EnrolledStudentItemDto[],
    meta: EnrolledStudentsPaginationMetaDto,
  ) {
    this.data = data;
    this.meta = meta;
  }
}

export class BatchEnrollResultDto {
  @ApiProperty({ description: 'Number of students successfully enrolled' })
  enrolled!: number;
  @ApiProperty({
    description: 'Student IDs skipped because they were already enrolled',
    type: [String],
  })
  skipped!: string[];
}

export class UnenrollResultDto {
  @ApiProperty() message!: string;
  @ApiProperty() deletedEnrollmentId!: string;
}
