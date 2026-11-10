import { BadRequestException } from '@nestjs/common';
import {
  resolveAttendanceTimeWindows,
  validateTimeWindows,
} from './time-window.util';
import {
  CHECKIN_EARLY_BUFFER_MINUTES,
  CHECKIN_GRACE_PERIOD_MINUTES,
  CHECKIN_MAX_LATE_MINUTES,
} from '../constants/attendance-queue.constants';

describe('time-window.util', () => {
  describe('resolveAttendanceTimeWindows', () => {
    it('returns system defaults when both session and section have null values', () => {
      const windows = resolveAttendanceTimeWindows({
        session: null,
        section: null,
      });

      expect(windows).toEqual({
        earlyBufferMinutes: CHECKIN_EARLY_BUFFER_MINUTES,
        gracePeriodMinutes: CHECKIN_GRACE_PERIOD_MINUTES,
        maxLateMinutes: CHECKIN_MAX_LATE_MINUTES,
      });
    });

    it('returns section defaults when session values are null or undefined', () => {
      const windows = resolveAttendanceTimeWindows({
        session: {
          earlyBufferMinutes: null,
          gracePeriodMinutes: null,
          maxLateMinutes: null,
        },
        section: {
          earlyBufferMinutes: 5,
          gracePeriodMinutes: 20,
          maxLateMinutes: 45,
        },
      });

      expect(windows).toEqual({
        earlyBufferMinutes: 5,
        gracePeriodMinutes: 20,
        maxLateMinutes: 45,
      });
    });

    it('session values override section defaults', () => {
      const windows = resolveAttendanceTimeWindows({
        session: {
          earlyBufferMinutes: 15,
          gracePeriodMinutes: 10,
          maxLateMinutes: 25,
        },
        section: {
          earlyBufferMinutes: 5,
          gracePeriodMinutes: 20,
          maxLateMinutes: 45,
        },
      });

      expect(windows).toEqual({
        earlyBufferMinutes: 15,
        gracePeriodMinutes: 10,
        maxLateMinutes: 25,
      });
    });

    it('partially overridden values fallback properly across levels', () => {
      const windows = resolveAttendanceTimeWindows({
        session: {
          earlyBufferMinutes: 20,
        },
        section: {
          gracePeriodMinutes: 10,
        },
      });

      expect(windows).toEqual({
        earlyBufferMinutes: 20,
        gracePeriodMinutes: 10,
        maxLateMinutes: CHECKIN_MAX_LATE_MINUTES,
      });
    });
  });

  describe('validateTimeWindows', () => {
    it('does not throw for valid windows', () => {
      expect(() =>
        validateTimeWindows({
          earlyBufferMinutes: 10,
          gracePeriodMinutes: 15,
          maxLateMinutes: 30,
        }),
      ).not.toThrow();

      // Grace period equals max late minutes is allowed
      expect(() =>
        validateTimeWindows({
          earlyBufferMinutes: 0,
          gracePeriodMinutes: 20,
          maxLateMinutes: 20,
        }),
      ).not.toThrow();
    });

    it('throws BadRequestException when gracePeriodMinutes > maxLateMinutes', () => {
      expect(() =>
        validateTimeWindows({
          gracePeriodMinutes: 30,
          maxLateMinutes: 15,
        }),
      ).toThrow(BadRequestException);
    });

    it('throws BadRequestException for negative values', () => {
      expect(() =>
        validateTimeWindows({
          earlyBufferMinutes: -5,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateTimeWindows({
          gracePeriodMinutes: -1,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateTimeWindows({
          maxLateMinutes: -10,
        }),
      ).toThrow(BadRequestException);
    });

    it('throws BadRequestException for out-of-range values', () => {
      expect(() =>
        validateTimeWindows({
          earlyBufferMinutes: 65,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateTimeWindows({
          gracePeriodMinutes: 185,
        }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateTimeWindows({
          maxLateMinutes: 200,
        }),
      ).toThrow(BadRequestException);
    });
  });
});
