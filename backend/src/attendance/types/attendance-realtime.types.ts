export const ATTENDANCE_EVENTS_CHANNEL = 'smart-attendance:attendance:events';
export const ATTENDANCE_EVENTS_VERSION = 1;

export type AttendanceRealtimeStatus =
  | 'present'
  | 'late'
  | 'pending'
  | 'failed';

/** Wire contract between AttendanceEventRelay (publisher) and the hub. */
export interface AttendanceRealtimeEnvelope {
  eventType: 'attendance-update';
  version: typeof ATTENDANCE_EVENTS_VERSION;
  publishedAt: string;
  jobId: string;
  studentId: string;
  sessionId: string;
  attendanceId: string;
  status: AttendanceRealtimeStatus;
  failureReason?: string;
  checkInMethod?: string;
  checkedInAt?: string;
  note?: string;
}

export type CheckinResultStatus =
  | 'processing'
  | 'present'
  | 'late'
  | 'absent'
  | 'failed';

/** Mirrors the existing JobStatusResponse shape so the student UI is unchanged. */
export interface CheckinResultEventData {
  jobId: string;
  status: CheckinResultStatus;
  attendanceStatus?: string;
  failureReason?: string;
  attendanceId?: string;
  note?: string;
}

export interface LiveRosterItem {
  enrollmentId: string;
  studentId: string;
  fullName: string;
  username: string;
  status: string;
  checkedInAt?: string;
  checkInMethod?: string;
  note?: string;
}

export interface LiveAttendanceUpdateEvent extends LiveRosterItem {
  sessionId: string;
  attendanceId: string;
  failureReason?: string;
}
