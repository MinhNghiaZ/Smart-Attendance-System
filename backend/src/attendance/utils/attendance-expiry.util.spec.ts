import {
  attendanceDeadline,
  canFinalizePending,
  expiredAttendanceNote,
  isAttendanceExpired,
} from './attendance-expiry.util';

const session = {
  sessionDate: new Date('2026-11-18T00:00:00Z'),
  sessionStatus: 'ongoing',
  maxLateMinutes: null,
  schedule: {
    startTime: new Date('1970-01-01T07:30:00Z'),
    section: { maxLateMinutes: null },
  },
};
const now = new Date('2026-11-18T01:01:00Z'); // 08:01 Vietnam
const pending = {
  status: 'pending',
  checkInMethod: 'SELF_CHECKIN',
  note: '[AUTO] MASK_DETECTED',
  checkedInAt: new Date('2026-11-18T00:40:00Z'),
  verificationSummary: null,
};

describe('attendance expiry policy', () => {
  it('uses Vietnam date and session > section > default window precedence', () => {
    expect(attendanceDeadline(session).toISOString()).toBe(
      '2026-11-18T01:00:00.000Z',
    );
    const sectionOverride = {
      ...session,
      schedule: { ...session.schedule, section: { maxLateMinutes: 45 } },
    };
    expect(attendanceDeadline(sectionOverride).toISOString()).toBe(
      '2026-11-18T01:15:00.000Z',
    );
    expect(
      attendanceDeadline({
        ...sectionOverride,
        maxLateMinutes: 0,
      }).toISOString(),
    ).toBe('2026-11-18T00:30:00.000Z');
  });

  it('keeps the entire final minute open, matching the submit guard', () => {
    expect(
      isAttendanceExpired(session, new Date('2026-11-18T01:00:59.999Z')),
    ).toBe(false);
    expect(isAttendanceExpired(session, now)).toBe(true);
  });

  it('recovers past sessions, skips future/cancelled sessions, and handles midnight', () => {
    expect(isAttendanceExpired(session, new Date('2026-11-19T00:00:00Z'))).toBe(
      true,
    );
    expect(isAttendanceExpired(session, new Date('2026-11-17T01:01:00Z'))).toBe(
      false,
    );
    expect(
      isAttendanceExpired({ ...session, sessionStatus: 'cancelled' }, now),
    ).toBe(false);
    expect(
      isAttendanceExpired({ ...session, sessionStatus: 'completed' }, now),
    ).toBe(true);
    const midnight = {
      ...session,
      schedule: {
        ...session.schedule,
        startTime: new Date('1970-01-01T23:50:00Z'),
      },
    };
    expect(
      isAttendanceExpired(midnight, new Date('2026-11-18T17:20:59Z')),
    ).toBe(false);
    expect(
      isAttendanceExpired(midnight, new Date('2026-11-18T17:21:00Z')),
    ).toBe(true);
  });

  it.each(['present', 'late', 'excused', 'absent'])(
    'preserves finalized status %s',
    (status) => {
      expect(canFinalizePending({ ...pending, status }, now)).toBe(false);
    },
  );

  it('preserves manual decisions and pending face review, including legacy notes', () => {
    expect(
      canFinalizePending({ ...pending, checkInMethod: 'MANUAL' }, now),
    ).toBe(false);
    expect(
      canFinalizePending({ ...pending, note: '[PENDING_FACE_REVIEW]' }, now),
    ).toBe(false);
    expect(
      canFinalizePending(
        { ...pending, verificationSummary: { faceStatus: 'pending_review' } },
        now,
      ),
    ).toBe(false);
  });

  it('defers recent attempts but finalizes failed or untouched pending records', () => {
    expect(
      canFinalizePending(
        { ...pending, checkedInAt: new Date(now.getTime() - 119_999) },
        now,
      ),
    ).toBe(false);
    expect(
      canFinalizePending(
        { ...pending, checkedInAt: new Date(now.getTime() - 120_000) },
        now,
      ),
    ).toBe(true);
    expect(
      canFinalizePending(
        { ...pending, checkInMethod: null, checkedInAt: null },
        now,
      ),
    ).toBe(true);
  });

  it('adds one expiry tag, preserves the original reason, and fits varchar(255)', () => {
    expect(expiredAttendanceNote(null)).toBe('[AUTO] CHECKIN_EXPIRED');
    expect(expiredAttendanceNote(pending.note)).toContain('MASK_DETECTED');
    const note = expiredAttendanceNote('a'.repeat(255));
    expect(note.length).toBeLessThanOrEqual(255);
    expect(note).toContain('CHECKIN_EXPIRED');
    expect(expiredAttendanceNote(note)).toBe(note);
  });
});
