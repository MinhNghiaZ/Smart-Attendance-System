import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  FaceVerificationStatus,
  VerificationLayerOutcome,
} from '../utils/verification-summary.util';

export class VerificationLayersDto {
  @ApiProperty({
    enum: ['passed', 'warning', 'failed', 'pending_review', 'skipped'],
  })
  network!: VerificationLayerOutcome;
  @ApiProperty({
    enum: ['passed', 'warning', 'failed', 'pending_review', 'skipped'],
  })
  gps!: VerificationLayerOutcome;
  @ApiProperty({
    enum: ['passed', 'warning', 'failed', 'pending_review', 'skipped'],
  })
  face!: VerificationLayerOutcome;
}

export class VerificationSummaryDto {
  @ApiProperty() passedSteps!: number;
  @ApiProperty() totalSteps!: number;
  @ApiProperty({ type: VerificationLayersDto })
  layers!: VerificationLayersDto;
  @ApiProperty({
    enum: [
      'matched',
      'auto_registered',
      'pending_review',
      'approved',
      'rejected',
      'failed',
      'skipped',
    ],
  })
  faceStatus!: FaceVerificationStatus;
  @ApiPropertyOptional({ nullable: true }) faceSimilarity!: number | null;
  @ApiPropertyOptional({ nullable: true }) gpsReason!: string | null;
  @ApiPropertyOptional({ nullable: true }) gpsDistanceMetres?: number | null;
  @ApiPropertyOptional({ nullable: true }) failureReason!: string | null;
}

export class SessionInfoDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() sectionId!: string;
  @ApiProperty() subjectName!: string;
  @ApiProperty() subjectCode!: string;
  @ApiProperty() room!: string;
  @ApiProperty({ description: 'YYYY-MM-DD' }) date!: string;
  @ApiProperty({ description: 'HH:mm' }) startTime!: string;
  @ApiProperty({ description: 'HH:mm' }) endTime!: string;
  @ApiProperty({ enum: ['scheduled', 'ongoing', 'completed', 'cancelled'] })
  sessionStatus!: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  @ApiProperty() validations!: {
    networkValidationEnabled: boolean;
    gpsValidationEnabled: boolean;
    faceValidationEnabled: boolean;
  };
  @ApiPropertyOptional() timeWindows?: {
    earlyBufferMinutes: number;
    gracePeriodMinutes: number;
    maxLateMinutes: number;
  };
}

export class AttendanceSummaryDto {
  @ApiProperty() totalStudents!: number;
  @ApiProperty() presentCount!: number;
  @ApiProperty() lateCount!: number;
  @ApiProperty() absentCount!: number;
  @ApiProperty() excusedCount!: number;
  @ApiProperty() pendingCount!: number;
}

export class StudentAttendanceRecordDto {
  @ApiProperty() enrollmentId!: string;
  @ApiProperty() studentId!: string;
  @ApiProperty({ description: 'Student code / username (MSSV)' }) mssv!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiPropertyOptional({ nullable: true }) avatarUrl!: string | null;
  @ApiProperty({ description: 'True if face embedding is registered' })
  faceRegistered!: boolean;
  @ApiPropertyOptional({ nullable: true }) attendanceId!: string | null;
  @ApiProperty({ enum: ['present', 'late', 'absent', 'excused', 'pending'] })
  status!: 'present' | 'late' | 'absent' | 'excused' | 'pending';
  @ApiPropertyOptional({ nullable: true, enum: ['SELF_CHECKIN', 'MANUAL'] })
  checkInMethod!: 'SELF_CHECKIN' | 'MANUAL' | null;
  @ApiPropertyOptional({ nullable: true, description: 'ISO 8601' })
  checkedInAt!: string | null;
  @ApiPropertyOptional({ nullable: true }) note!: string | null;
  @ApiPropertyOptional({ nullable: true }) confidence!: number | null;
  @ApiPropertyOptional() hasPhoto?: boolean;
  @ApiPropertyOptional({ nullable: true }) recognitionResult?: string | null;
  @ApiPropertyOptional({ type: VerificationSummaryDto, nullable: true })
  verificationSummary?: VerificationSummaryDto | null;
  @ApiPropertyOptional({ nullable: true }) deviceInfo!: string | null;
  @ApiPropertyOptional({ nullable: true }) ipAddress!: string | null;
  @ApiProperty({
    description: 'True if checkInMethod === MANUAL or updatedBy is set',
  })
  isOverridden!: boolean;
  @ApiPropertyOptional({ nullable: true }) updatedBy!: string | null;
  @ApiPropertyOptional({ nullable: true }) updatedAt!: string | null;
}

export class SessionAttendanceDetailResponseDto {
  @ApiProperty({ type: SessionInfoDto }) session!: SessionInfoDto;
  @ApiProperty({ type: AttendanceSummaryDto }) summary!: AttendanceSummaryDto;
  @ApiProperty({ type: [StudentAttendanceRecordDto] })
  students!: StudentAttendanceRecordDto[];
}
