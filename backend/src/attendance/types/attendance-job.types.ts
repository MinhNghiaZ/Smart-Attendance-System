export type AttendanceCheckInMethod = 'SELF_CHECKIN' | 'MANUAL';

export interface AttendanceSubmissionJobData {
  studentId: string;
  sessionId: string;
  submittedBy: string;
  checkInMethod: AttendanceCheckInMethod;
  note?: string;
}

export interface AttendanceSubmissionJobResult {
  attendanceId: string;
  status: 'pending' | 'present' | 'absent' | 'late' | 'excused';
}

export interface AttendanceQueuedResponse {
  jobId: string;
  queue: string;
  status: 'queued';
}
