import { ApiProperty } from '@nestjs/swagger';

export class SessionAttendanceSummaryDto {
  @ApiProperty() totalStudents!: number;
  @ApiProperty() presentCount!: number;
  @ApiProperty() lateCount!: number;
  @ApiProperty() absentCount!: number;
  @ApiProperty() excusedCount!: number;
  @ApiProperty() pendingCount!: number;
  @ApiProperty({
    description:
      'Percentage of (present + late) / totalStudents * 100, rounded',
  })
  attendanceRate!: number;
}

export class SessionValidationsDto {
  @ApiProperty() networkEnabled!: boolean;
  @ApiProperty() gpsEnabled!: boolean;
  @ApiProperty() faceEnabled!: boolean;
}

export class ClassSessionItemDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty({ description: 'YYYY-MM-DD' }) date!: string;
  @ApiProperty({
    enum: [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ],
  })
  dayOfWeek!: string;
  @ApiProperty({ description: 'HH:mm' }) startTime!: string;
  @ApiProperty({ description: 'HH:mm' }) endTime!: string;
  @ApiProperty({ description: 'Room code e.g. "B4-101"' }) room!: string;
  @ApiProperty({ enum: ['scheduled', 'ongoing', 'completed', 'cancelled'] })
  sessionStatus!: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  @ApiProperty({ type: SessionValidationsDto })
  validations!: SessionValidationsDto;
  @ApiProperty({ type: SessionAttendanceSummaryDto })
  summary!: SessionAttendanceSummaryDto;
}

export class SessionPaginationMetaDto {
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() totalPages!: number;
}

export class PaginatedClassSessionResponseDto {
  @ApiProperty({ type: [ClassSessionItemDto] }) data!: ClassSessionItemDto[];
  @ApiProperty({ type: SessionPaginationMetaDto })
  meta!: SessionPaginationMetaDto;

  constructor(data: ClassSessionItemDto[], meta: SessionPaginationMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}
