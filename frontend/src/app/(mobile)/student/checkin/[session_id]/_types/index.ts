import type { VerificationSummary } from '@/lib/api/hooks/attendance';

// Luồng: face → submitting (polling) → result
export type CheckinStep = 'face' | 'submitting' | 'result';

export interface SessionInfo {
  session_id: string;
  subject_name: string;
  subject_code?: string;
  room_name: string;
  start_time: string;
  end_time: string;
}

/**
 * Kết quả cuối cùng trả về từ server sau khi worker xử lý 3 lớp xác thực.
 * Frontend nhận qua polling GET /attendance/jobs/:jobId/status
 */
export interface CheckinResult {
  verificationSummary?: Omit<VerificationSummary, 'gpsDistanceMetres'>;
  /** present = điểm danh thành công, late = đi trễ nhưng được ghi nhận,
   *  absent = thất bại 1 trong 3 lớp, locked = giảng viên đã khóa, failed = lỗi hệ thống */
  status: 'present' | 'late' | 'absent' | 'locked' | 'failed';
  failureReason?: string;
  attendanceId?: string;
  subjectName?: string;
  checkedInAt?: string;
  note?: string;
}

/**
 * Dữ liệu GPS thu thập được từ browser (lưu tạm ở state, không gửi server riêng lẻ).
 */
export interface GpsData {
  latitude: number;
  longitude: number;
  accuracy: number;
}
