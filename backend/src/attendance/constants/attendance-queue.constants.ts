export const ATTENDANCE_QUEUE_NAME = 'attendance';
export const ATTENDANCE_SUBMIT_JOB_NAME = 'submit-attendance';

export const ATTENDANCE_QUEUE_PREFIX = 'smart-attendance';
export const ATTENDANCE_QUEUE_CONCURRENCY = 2;
export const ATTENDANCE_QUEUE_RETRY_ATTEMPTS = 3;
export const ATTENDANCE_QUEUE_RETRY_DELAY_MS = 2_000;

// ── Attendance time-window thresholds ──────────────────────────────────────
/** Minutes before startTime that the check-in gate opens (e.g. 10 → opens at 07:20 for a 07:30 class). */
export const CHECKIN_EARLY_BUFFER_MINUTES = 10;
/** Minutes after startTime still counted as on-time "present" (e.g. 15 → 07:30–07:45 = present). */
export const CHECKIN_GRACE_PERIOD_MINUTES = 15;
/** Minutes after startTime beyond which check-in is "late"; after this the gate closes (e.g. 30 → 07:46–08:00 = late, >08:00 = expired). */
export const CHECKIN_MAX_LATE_MINUTES = 30;
