import { describe, it, expect, beforeEach } from 'vitest';
import {
  ErrorCode,
  ERROR_MESSAGES_VI,
  ERROR_MESSAGES_EN,
  getCurrentLocale,
  getErrorMessage,
  AppError,
  ApiError,
  ValidationError,
  parseApiError,
} from '../errors';

describe('Error System & Bilingual Error Codes (errors.ts)', () => {
  beforeEach(() => {
    document.cookie = 'NEXT_LOCALE=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
  });

  it('defines non-empty Vietnamese and English messages for all 19 ErrorCode enum values', () => {
    const allCodes = Object.values(ErrorCode);
    expect(allCodes.length).toBeGreaterThanOrEqual(19);

    for (const code of allCodes) {
      expect(ERROR_MESSAGES_VI[code]).toBeDefined();
      expect(ERROR_MESSAGES_VI[code].length).toBeGreaterThan(5);
      expect(ERROR_MESSAGES_EN[code]).toBeDefined();
      expect(ERROR_MESSAGES_EN[code].length).toBeGreaterThan(5);
      expect(ERROR_MESSAGES_VI[code]).not.toBe(ERROR_MESSAGES_EN[code]);
    }
  });

  it('reads locale from NEXT_LOCALE cookie and defaults to vi', () => {
    expect(getCurrentLocale()).toBe('vi');

    document.cookie = 'NEXT_LOCALE=en';
    expect(getCurrentLocale()).toBe('en');

    document.cookie = 'NEXT_LOCALE=vi';
    expect(getCurrentLocale()).toBe('vi');
  });

  it('getErrorMessage returns localized message based on explicit lang or cookie', () => {
    expect(getErrorMessage(ErrorCode.FACE_NOT_MATCHED, 'vi')).toBe(
      'Khuôn mặt không khớp. Vui lòng thử lại.',
    );
    expect(getErrorMessage(ErrorCode.FACE_NOT_MATCHED, 'en')).toBe(
      'Face does not match. Please try again.',
    );

    document.cookie = 'NEXT_LOCALE=en';
    expect(getErrorMessage(ErrorCode.LOCATION_REJECTED)).toBe(
      'Your location is outside the classroom area.',
    );
  });

  it('constructs AppError, ApiError, and ValidationError with proper metadata', () => {
    const appErr = new AppError(ErrorCode.SESSION_EXPIRED);
    expect(appErr).toBeInstanceOf(Error);
    expect(appErr.name).toBe('AppError');
    expect(appErr.code).toBe(ErrorCode.SESSION_EXPIRED);
    expect(appErr.timestamp).toBeInstanceOf(Date);
    expect(appErr.message).toBe(ERROR_MESSAGES_VI[ErrorCode.SESSION_EXPIRED]);

    const apiErr = new ApiError(403, ErrorCode.FORBIDDEN, 'Custom forbidden', {
      role: 'student',
    });
    expect(apiErr).toBeInstanceOf(AppError);
    expect(apiErr.name).toBe('ApiError');
    expect(apiErr.statusCode).toBe(403);
    expect(apiErr.code).toBe(ErrorCode.FORBIDDEN);
    expect(apiErr.message).toBe('Custom forbidden');
    expect(apiErr.details).toEqual({ role: 'student' });

    const valErr = new ValidationError([
      { field: 'username', message: 'Required' },
    ]);
    expect(valErr).toBeInstanceOf(AppError);
    expect(valErr.name).toBe('ValidationError');
    expect(valErr.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(valErr.fieldErrors).toHaveLength(1);
  });

  it('parseApiError extracts backend error envelope or maps HTTP status codes accurately', () => {
    // 1. Explicit backend error envelope
    const explicit = parseApiError(422, {
      error: {
        code: ErrorCode.FACE_NOT_REGISTERED,
        message: 'Chưa đăng ký khuôn mặt.',
        details: { studentId: 'stu-1' },
      },
    });
    expect(explicit.statusCode).toBe(422);
    expect(explicit.code).toBe(ErrorCode.FACE_NOT_REGISTERED);
    expect(explicit.message).toBe('Chưa đăng ký khuôn mặt.');
    expect(explicit.details).toEqual({ studentId: 'stu-1' });

    // 2. Fallback HTTP status mappings
    const statusMap: Array<[number, ErrorCode]> = [
      [400, ErrorCode.VALIDATION_ERROR],
      [401, ErrorCode.UNAUTHORIZED],
      [403, ErrorCode.FORBIDDEN],
      [404, ErrorCode.NOT_FOUND],
      [408, ErrorCode.TIMEOUT],
      [409, ErrorCode.ALREADY_CHECKED_IN],
      [422, ErrorCode.VALIDATION_ERROR],
      [429, ErrorCode.TOO_MANY_REQUESTS],
      [500, ErrorCode.SERVER_ERROR],
      [502, ErrorCode.SERVER_ERROR],
      [503, ErrorCode.SERVER_ERROR],
      [418, ErrorCode.UNKNOWN],
    ];

    for (const [status, expectedCode] of statusMap) {
      const parsed = parseApiError(status);
      expect(parsed.statusCode).toBe(status);
      expect(parsed.code).toBe(expectedCode);
    }
  });
});
