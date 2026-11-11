import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FaceReviewItemDto {
  @ApiProperty({ description: 'Attendance ID' })
  attendanceId!: string;

  @ApiProperty({ description: 'Student User ID' })
  studentId!: string;

  @ApiProperty({ description: 'Student Full Name' })
  studentName!: string;

  @ApiProperty({ description: 'Student Code (MSSV)' })
  mssv!: string;

  @ApiProperty({ description: 'Timestamp when re-registration photo was captured' })
  capturedAt!: string;

  @ApiProperty({ description: 'Current attendance status' })
  status!: string;

  @ApiPropertyOptional({ description: 'Attendance note / flag' })
  note?: string;
}

export class FaceReviewActionResponseDto {
  @ApiProperty({ description: 'Whether the review action succeeded' })
  success!: boolean;

  @ApiProperty({ description: 'Result message' })
  message!: string;

  @ApiProperty({ description: 'Attendance ID affected' })
  attendanceId!: string;

  @ApiProperty({ description: 'Updated attendance status' })
  newStatus!: string;
}
