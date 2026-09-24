import { resolveEffectiveSessionStatus } from './session-status.util';

describe('resolveEffectiveSessionStatus', () => {
  const toDate = (year: number, month: number, day: number) =>
    new Date(Date.UTC(year, month - 1, day));
  const toTime = (hour: number, minute: number) =>
    new Date(Date.UTC(1970, 0, 1, hour, minute));

  it('should return cancelled if stored status is cancelled', () => {
    const res = resolveEffectiveSessionStatus(
      'cancelled',
      toDate(2026, 8, 10),
      toTime(8, 0),
      toTime(10, 0),
    );
    expect(res).toBe('cancelled');
  });

  it('should return completed if stored status is completed', () => {
    const res = resolveEffectiveSessionStatus(
      'completed',
      toDate(2026, 8, 30),
      toTime(8, 0),
      toTime(10, 0),
    );
    expect(res).toBe('completed');
  });

  it('should return completed for past dates', () => {
    const pastDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const res = resolveEffectiveSessionStatus(
      'scheduled',
      pastDate,
      toTime(8, 0),
      toTime(10, 0),
    );
    expect(res).toBe('completed');
  });

  it('should return scheduled for future dates', () => {
    const futureDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const res = resolveEffectiveSessionStatus(
      'scheduled',
      futureDate,
      toTime(8, 0),
      toTime(10, 0),
    );
    expect(res).toBe('scheduled');
  });

  it('should return ongoing for today session covering whole day 00:00 - 23:59', () => {
    const now = new Date();
    const vnMs = now.getTime() + 7 * 60 * 60 * 1000;
    const vnDate = new Date(vnMs);
    const todayDate = new Date(
      Date.UTC(
        vnDate.getUTCFullYear(),
        vnDate.getUTCMonth(),
        vnDate.getUTCDate(),
      ),
    );

    const res = resolveEffectiveSessionStatus(
      'scheduled',
      todayDate,
      toTime(0, 0),
      toTime(23, 59),
    );
    expect(res).toBe('ongoing');
  });
});
