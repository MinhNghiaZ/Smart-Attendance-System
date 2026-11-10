export interface TodaySession {
  sessionId: string;
  subjectName: string;
  subjectCode: string;
  roomName: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  attendanceStatus: 'pending' | 'present' | 'late' | 'absent' | 'excused';
  checkedInAt: string | null;
  /**
   * True khi giảng viên/admin đã chốt kết quả thủ công (checkInMethod = 'MANUAL').
   * Khi true, ẩn nút Điểm danh — sinh viên không được tự điểm danh lại.
   */
  isLockedByManual: boolean;
  validations: {
    networkEnabled: boolean;
    gpsEnabled: boolean;
    faceEnabled: boolean;
  };
  timeWindows?: {
    earlyBufferMinutes: number;
    gracePeriodMinutes: number;
    maxLateMinutes: number;
  };
}

export interface StudentUser {
  id: string;
  full_name: string;
  student_code: string;
  email: string;
  avatar_initial: string; // first letter of name
}
