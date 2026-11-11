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

  @ApiPropertyOptional({ description: 'Student Code alias' })
  studentCode?: string;

  @ApiProperty({
    description: 'Timestamp when re-registration photo was captured',
  })
  capturedAt!: string;

  @ApiPropertyOptional({
    description: 'Timestamp when re-registration was submitted',
  })
  submittedAt?: string;

  @ApiProperty({ description: 'Current attendance status' })
  status!: string;

  @ApiPropertyOptional({ description: 'Attendance note / flag' })
  note?: string;

  @ApiProperty({
    description:
      'Whether student has an original reference face photo/embedding',
  })
  hasOriginalFace!: boolean;

  @ApiProperty({ description: 'Whether check-in captured photo is available' })
  hasCheckInPhoto!: boolean;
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
