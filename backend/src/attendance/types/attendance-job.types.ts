export type AttendanceCheckInMethod = 'SELF_CHECKIN' | 'MANUAL';

export interface AttendanceSubmissionJobData {
  studentId: string;
  sessionId: string;
  submittedBy: string;
  checkInMethod: AttendanceCheckInMethod;
  note?: string;
  /** Client IP forwarded from the controller (Layer 1 — IP check). */
  ipAddress: string;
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
  attendanceId: string;
  status: 'pending' | 'present' | 'absent' | 'late' | 'excused';
  /** Populated when status !== 'present' */
  failureReason?: string;
}

export interface AttendanceQueuedResponse {
  jobId: string;
  queue: string;
  status: 'queued';
}
