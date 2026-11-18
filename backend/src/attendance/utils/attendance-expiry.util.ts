import { resolveAttendanceTimeWindows } from './time-window.util';

export const CHECKIN_EXPIRED_NOTE = '[AUTO] CHECKIN_EXPIRED';
const MINUTE_MS = 60_000;
const VN_OFFSET_MS = 7 * 60 * MINUTE_MS;
// Let in-flight AI requests finish before finalizing an attempted check-in.
const PROCESSING_GRACE_MS = 2 * MINUTE_MS;

interface ExpirySession {
  sessionDate: Date;
  sessionStatus: string;
  maxLateMinutes: number | null;
  schedule: {
    startTime: Date;
    section: { maxLateMinutes: number | null };
  };
}

export function attendanceDeadline(session: ExpirySession): Date {
  const { maxLateMinutes } = resolveAttendanceTimeWindows({
    session,
    section: session.schedule.section,
  });
  const start = session.schedule.startTime;
  return new Date(
    session.sessionDate.getTime() -
      VN_OFFSET_MS +
      (start.getUTCHours() * 60 + start.getUTCMinutes() + maxLateMinutes) *
        MINUTE_MS,
  );
}

export function isAttendanceExpired(
  session: ExpirySession,
  now: Date,
): boolean {
  // The existing submission guard compares whole minutes and allows diff == maxLate.
  return (
    session.sessionStatus !== 'cancelled' &&
    Math.floor(now.getTime() / MINUTE_MS) >
      Math.floor(attendanceDeadline(session).getTime() / MINUTE_MS)
  );
}

export function canFinalizePending(
  record: {
    status: string;
    checkInMethod: string | null;
    note: string | null;
    checkedInAt: Date | null;
    verificationSummary: unknown;
  },
  now: Date,
): boolean {
  if (record.status !== 'pending' || record.checkInMethod === 'MANUAL')
    return false;
  const summary = record.verificationSummary as { faceStatus?: string } | null;
  if (
    summary?.faceStatus === 'pending_review' ||
    record.note?.includes('PENDING_FACE_REVIEW')
  )
    return false;
  return (
    !record.checkedInAt ||
    now.getTime() - record.checkedInAt.getTime() >= PROCESSING_GRACE_MS
  );
}

export function expiredAttendanceNote(note: string | null): string {
  if (!note) return CHECKIN_EXPIRED_NOTE;
  if (note.includes('CHECKIN_EXPIRED')) return note;
  const suffix = ' | CHECKIN_EXPIRED';
  return `${Array.from(note)
    .slice(0, 255 - suffix.length)
    .join('')}${suffix}`;
}
