import type { VerificationSummary } from '../utils/verification-summary.util';

export type AttendanceCheckInMethod = 'SELF_CHECKIN' | 'MANUAL';

export interface AttendanceSubmissionJobData {
  studentId: string;
  sessionId: string;
  submittedBy: string;
  checkInMethod: AttendanceCheckInMethod;
  note?: string;
  /** Flag indicating student requested face re-registration after failed match attempt */
  isReRegistration?: boolean;
  /** Client IP forwarded from the controller (Layer 1 — IP check). */
  ipAddress: string;
  /** Client User-Agent / Device info forwarded from the controller. */
  deviceInfo?: string;
  /** Student GPS latitude — undefined if gpsValidationEnabled is false. */
  gpsLat?: number;
  /** Student GPS longitude — undefined if gpsValidationEnabled is false. */
  gpsLng?: number;
  /**
   * Base64-encoded face image (JPEG/PNG, cropped 1:1 by MediaPipe on client).
   * Undefined if faceValidationEnabled is false.
   */
  imageBase64?: string;
}

export interface AttendanceSubmissionJobResult {
  verificationSummary?: Omit<VerificationSummary, 'gpsDistanceMetres'>;
  attendanceId: string;
  status: 'pending' | 'present' | 'absent' | 'late' | 'excused';
  /** Populated when status !== 'present' */
  failureReason?: string;
  note?: string;
}

export interface AttendanceQueuedResponse {
  jobId: string;
  queue: string;
  status: 'queued';
}

// ── Job polling types ──────────────────────────────────────────────────────

export interface JobStatusResponse {
  verificationSummary?: Omit<VerificationSummary, 'gpsDistanceMetres'>;
  jobId: string;
  /** processing: worker chưa xong | present/late/absent: xong | failed: hệ thống lỗi */
  status: 'processing' | 'present' | 'late' | 'absent' | 'failed';
  attendanceStatus?: 'pending' | 'present' | 'absent' | 'late' | 'excused';
  failureReason?: string;
  attendanceId?: string;
  note?: string;
}

// ── Today sessions DTO ─────────────────────────────────────────────────────

export interface TodaySessionDto {
  sessionId: string;
  subjectName: string;
  subjectCode: string;
  roomName: string;
  /** HH:MM format */
  startTime: string;
  /** HH:MM format */
  endTime: string;
  attendanceStatus: 'pending' | 'present' | 'absent' | 'late' | 'excused';
  checkedInAt: string | null;
  /**
   * True khi bản ghi điểm danh đã được giảng viên/admin can thiệp thủ công
   * (checkInMethod === 'MANUAL'). Khi true, sinh viên KHÔNG được phép tự điểm danh lại.
   */
  isLockedByManual: boolean;
  validations: {
    networkEnabled: boolean;
    gpsEnabled: boolean;
    faceEnabled: boolean;
  };
  timeWindows: {
    earlyBufferMinutes: number;
    gracePeriodMinutes: number;
    maxLateMinutes: number;
  };
}

export interface AttendanceHistoryDto {
  id: string;
  subject_name: string;
  subject_code: string;
  date: string; // DD/MM/YYYY
  time: string; // HH:mm
  status: 'present' | 'late' | 'absent' | 'excused';
  method: 'face_recognition' | 'manual' | 'location';
  confidence?: number;
  semester: string;
  note?: string;
}
