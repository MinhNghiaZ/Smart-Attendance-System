export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  courseId: string;
  courseName: string;
  date: string;       // ISO date string
  time: string;       // HH:mm format
  status: AttendanceStatus;
  method: 'face' | 'gps' | 'manual' | 'qr';
  teacherId: string;
  teacherName: string;
}

export interface AttendanceSummary {
  totalSessions: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  rate: number; // percentage
}

export interface DailyAttendance {
  date: string;
  present: number;
  absent: number;
  late: number;
  total: number;
}
