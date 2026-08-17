export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused' | 'pending';

export interface ClassSession {
  sessionId: string;
  date: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  room: string;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  totalStudents: number;
}

export interface StudentEnrollment {
  id: string;
  mssv: string;
  name: string;
  email: string;
  avatar: string;
  faceRegistered: boolean;
  attendanceRate: number;
}

export interface SessionStudent {
  enrollmentId: string;
  attendanceId?: string;
  mssv: string;
  name: string;
  email: string;
  avatar: string;
  device: string;
  checkinTime: string | null;
  method: 'face_recognition' | 'manual' | null;
  status: AttendanceStatus;
}
