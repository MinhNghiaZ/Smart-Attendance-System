const VN_OFFSET_MS = 7 * 60 * 60 * 1000; // UTC+7

// ── Shared Vietnam timezone helpers ─────────────────────────────────────────

/**
 * Returns a Date whose UTC fields represent the current Vietnam local time.
 * For example, at 09:15 VN time this returns a Date where getUTCHours() === 9.
 */
export function getVietnamNow(): Date {
  return new Date(Date.now() + VN_OFFSET_MS);
}

/**
 * Returns today's date string in 'YYYY-MM-DD' format using Vietnam local time.
 */
export function getVietnamTodayStr(): string {
  return getVietnamNow().toISOString().slice(0, 10);
}

/**
 * Combines a calendar date (from a Prisma \@db.Date column) with a time object
 * (from a Prisma \@db.Time column, which is stored as 1970-01-01THH:mm:ss.000Z)
 * to produce a full UTC timestamp.
 *
 * Uses getUTCHours() / getUTCMinutes() because Prisma stores @db.Time values
 * with meaningful hours/minutes in the UTC fields of the epoch date.
 */
export function combineDateAndTime(sessionDate: Date, timeObj: Date): Date {
  const result = new Date(sessionDate);
  result.setUTCHours(timeObj.getUTCHours(), timeObj.getUTCMinutes(), 0, 0);
  return result;
}

// ── Session status resolution ────────────────────────────────────────────────

/**
 * Resolves the effective status of a class session based on its stored status,
 * scheduled date, start time, and end time relative to Vietnam local time (UTC+7).
 */
export function resolveEffectiveSessionStatus(
  storedStatus: string,
  sessionDate: Date | null | undefined,
  startTime: Date | null | undefined,
  endTime: Date | null | undefined,
): 'scheduled' | 'ongoing' | 'completed' | 'cancelled' {
  if (
    storedStatus === 'cancelled' ||
    storedStatus === 'completed' ||
    !sessionDate
  ) {
    return (storedStatus || 'scheduled') as
      | 'scheduled'
      | 'ongoing'
      | 'completed'
      | 'cancelled';
  }

  const vnDate = getVietnamNow();
  const todayStr = getVietnamTodayStr();
  const sessionDateStr = sessionDate.toISOString().slice(0, 10);

  if (sessionDateStr < todayStr) {
    return 'completed';
  }
  if (sessionDateStr > todayStr) {
    return 'scheduled';
  }

  // Same day (today in Vietnam)
  const currentMinutes = vnDate.getUTCHours() * 60 + vnDate.getUTCMinutes();
  const startH = startTime ? startTime.getUTCHours() : 0;
  const startM = startTime ? startTime.getUTCMinutes() : 0;
  const endH = endTime ? endTime.getUTCHours() : 23;
  const endM = endTime ? endTime.getUTCMinutes() : 59;

  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (currentMinutes > endMinutes) {
    return 'completed';
  }
  if (currentMinutes >= startMinutes && currentMinutes <= endMinutes) {
    return 'ongoing';
  }
  return 'scheduled';
}
