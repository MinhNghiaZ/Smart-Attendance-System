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
  if (storedStatus === 'cancelled' || storedStatus === 'completed' || !sessionDate) {
    return (storedStatus || 'scheduled') as 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  }

  const now = new Date();
  const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
  const vnDate = new Date(vnMs);
  const todayStr = vnDate.toISOString().slice(0, 10);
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
