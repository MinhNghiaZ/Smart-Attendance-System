import { BadRequestException } from '@nestjs/common';
import {
  CHECKIN_EARLY_BUFFER_MINUTES,
  CHECKIN_GRACE_PERIOD_MINUTES,
  CHECKIN_MAX_LATE_MINUTES,
} from '../constants/attendance-queue.constants';

export interface AttendanceTimeWindowsInput {
  earlyBufferMinutes?: number | null;
  gracePeriodMinutes?: number | null;
  maxLateMinutes?: number | null;
}

export interface EffectiveTimeWindows {
  earlyBufferMinutes: number;
  gracePeriodMinutes: number;
  maxLateMinutes: number;
}

export function validateTimeWindows(
  windows: Partial<AttendanceTimeWindowsInput>,
): void {
  const { earlyBufferMinutes, gracePeriodMinutes, maxLateMinutes } = windows;

  if (earlyBufferMinutes !== undefined && earlyBufferMinutes !== null) {
    if (earlyBufferMinutes < 0 || earlyBufferMinutes > 60) {
      throw new BadRequestException(
        'earlyBufferMinutes must be between 0 and 60 minutes',
      );
    }
  }

  if (gracePeriodMinutes !== undefined && gracePeriodMinutes !== null) {
    if (gracePeriodMinutes < 0 || gracePeriodMinutes > 180) {
      throw new BadRequestException(
        'gracePeriodMinutes must be between 0 and 180 minutes',
      );
    }
  }

  if (maxLateMinutes !== undefined && maxLateMinutes !== null) {
    if (maxLateMinutes < 0 || maxLateMinutes > 180) {
      throw new BadRequestException(
        'maxLateMinutes must be between 0 and 180 minutes',
      );
    }
  }

  if (
    gracePeriodMinutes !== undefined &&
    gracePeriodMinutes !== null &&
    maxLateMinutes !== undefined &&
    maxLateMinutes !== null
  ) {
    if (gracePeriodMinutes > maxLateMinutes) {
      throw new BadRequestException(
        'gracePeriodMinutes cannot be greater than maxLateMinutes',
      );
    }
  }
}

export function resolveAttendanceTimeWindows(options: {
  session?: AttendanceTimeWindowsInput | null;
  section?: AttendanceTimeWindowsInput | null;
}): EffectiveTimeWindows {
  const session = options.session ?? {};
  const section = options.section ?? {};

  const earlyBufferMinutes =
    session.earlyBufferMinutes ??
    section.earlyBufferMinutes ??
    CHECKIN_EARLY_BUFFER_MINUTES;

  const gracePeriodMinutes =
    session.gracePeriodMinutes ??
    section.gracePeriodMinutes ??
    CHECKIN_GRACE_PERIOD_MINUTES;

  const maxLateMinutes =
    session.maxLateMinutes ??
    section.maxLateMinutes ??
    CHECKIN_MAX_LATE_MINUTES;

  return {
    earlyBufferMinutes,
    gracePeriodMinutes,
    maxLateMinutes,
  };
}
