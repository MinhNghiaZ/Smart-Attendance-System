/**
 * 🛡️ Error Types & Codes — Hệ thống phân loại lỗi chuẩn hóa
 *
 * Tất cả error trong app đều kế thừa từ AppError.
 * ErrorCode enum map 1-1 với các mã lỗi từ Backend API.
 */

// ── Error Codes ────────────────────────────────────────────
export enum ErrorCode {
  // Auth errors
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',

  // Attendance errors
  SESSION_EXPIRED = 'SESSION_EXPIRED',
  SESSION_NOT_FOUND = 'SESSION_NOT_FOUND',
  FACE_NOT_MATCHED = 'FACE_NOT_MATCHED',
  FACE_NOT_REGISTERED = 'FACE_NOT_REGISTERED',
  LOCATION_REJECTED = 'LOCATION_REJECTED',
  ALREADY_CHECKED_IN = 'ALREADY_CHECKED_IN',

  // Upload / Validation errors
  FILE_TOO_LARGE = 'FILE_TOO_LARGE',
  INVALID_FILE_TYPE = 'INVALID_FILE_TYPE',
  VALIDATION_ERROR = 'VALIDATION_ERROR',

  // Network / Generic errors
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT = 'TIMEOUT',
  SERVER_ERROR = 'SERVER_ERROR',
  TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS',
  NOT_FOUND = 'NOT_FOUND',
  UNKNOWN = 'UNKNOWN',
}

// ── Error Messages (tiếng Việt mặc định) ──────────────────
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  [ErrorCode.INVALID_CREDENTIALS]: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
  [ErrorCode.TOKEN_EXPIRED]: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  [ErrorCode.ACCOUNT_LOCKED]: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  [ErrorCode.UNAUTHORIZED]: 'Bạn cần đăng nhập để thực hiện thao tác này.',
  [ErrorCode.FORBIDDEN]: 'Bạn không có quyền truy cập tài nguyên này.',

  [ErrorCode.SESSION_EXPIRED]: 'Buổi học đã kết thúc hoặc chưa bắt đầu.',
  [ErrorCode.SESSION_NOT_FOUND]: 'Không tìm thấy buổi học.',
  [ErrorCode.FACE_NOT_MATCHED]: 'Khuôn mặt không khớp. Vui lòng thử lại.',
  [ErrorCode.FACE_NOT_REGISTERED]: 'Chưa đăng ký khuôn mặt. Vui lòng đăng ký trước khi điểm danh.',
  [ErrorCode.LOCATION_REJECTED]: 'Vị trí của bạn nằm ngoài phạm vi phòng học.',
  [ErrorCode.ALREADY_CHECKED_IN]: 'Bạn đã điểm danh cho buổi học này rồi.',

  [ErrorCode.FILE_TOO_LARGE]: 'Kích thước file vượt quá giới hạn cho phép.',
  [ErrorCode.INVALID_FILE_TYPE]: 'Định dạng file không được hỗ trợ.',
  [ErrorCode.VALIDATION_ERROR]: 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.',

  [ErrorCode.NETWORK_ERROR]: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng.',
  [ErrorCode.TIMEOUT]: 'Yêu cầu đã hết thời gian chờ. Vui lòng thử lại.',
  [ErrorCode.SERVER_ERROR]: 'Máy chủ gặp sự cố. Vui lòng thử lại sau.',
  [ErrorCode.TOO_MANY_REQUESTS]: 'Bạn đã thao tác quá nhiều lần. Vui lòng đợi một lát rồi thử lại.',
  [ErrorCode.NOT_FOUND]: 'Không tìm thấy tài nguyên yêu cầu.',
  [ErrorCode.UNKNOWN]: 'Đã xảy ra lỗi không xác định.',
};

// ── Base Error Class ───────────────────────────────────────
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly timestamp: Date;

  constructor(code: ErrorCode, message?: string) {
    super(message || ERROR_MESSAGES[code]);
    this.name = 'AppError';
    this.code = code;
    this.timestamp = new Date();
  }
}

// ── API Error ──────────────────────────────────────────────
export class ApiError extends AppError {
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message?: string,
    details?: Record<string, unknown>,
  ) {
    super(code, message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

// ── Validation Error ───────────────────────────────────────
export interface FieldError {
  field: string;
  message: string;
}

export class ValidationError extends AppError {
  public readonly fieldErrors: FieldError[];

  constructor(fieldErrors: FieldError[], message?: string) {
    super(ErrorCode.VALIDATION_ERROR, message);
    this.name = 'ValidationError';
    this.fieldErrors = fieldErrors;
  }
}

// ── Helper: Parse API error response ───────────────────────
export function parseApiError(statusCode: number, body?: Record<string, unknown>): ApiError {
  const errorBody = body?.error as Record<string, unknown> | undefined;
  const code = (errorBody?.code as ErrorCode) || mapStatusToErrorCode(statusCode);
  const message = (errorBody?.message as string) || ERROR_MESSAGES[code];
  const details = errorBody?.details as Record<string, unknown> | undefined;

  return new ApiError(statusCode, code, message, details);
}

function mapStatusToErrorCode(statusCode: number): ErrorCode {
  switch (statusCode) {
    case 400: return ErrorCode.VALIDATION_ERROR;
    case 401: return ErrorCode.UNAUTHORIZED;
    case 403: return ErrorCode.FORBIDDEN;
    case 404: return ErrorCode.NOT_FOUND;
    case 408: return ErrorCode.TIMEOUT;
    case 409: return ErrorCode.ALREADY_CHECKED_IN;
    case 422: return ErrorCode.VALIDATION_ERROR;
    case 429: return ErrorCode.TOO_MANY_REQUESTS;
    default:
      if (statusCode >= 500) return ErrorCode.SERVER_ERROR;
      return ErrorCode.UNKNOWN;
  }
}
