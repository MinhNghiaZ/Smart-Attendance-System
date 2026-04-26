export type UserRole = 'admin' | 'teacher' | 'student';

export interface BaseUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  phone?: string;
}

export interface Student extends BaseUser {
  role: 'student';
  studentId: string; // e.g. SV001
  major: string;     // Ngành học (e.g. CNTT)
  className: string; // Lớp sinh hoạt (e.g. CNTT-K20)
}

export interface Teacher extends BaseUser {
  role: 'teacher';
  teacherId: string; // e.g. GV001
  department: string; // Khoa (e.g. Khoa CNTT)
}

export interface Admin extends BaseUser {
  role: 'admin';
}

export type User = Student | Teacher | Admin;

export interface Course {
  id: string;
  courseCode: string; // e.g. CS101
  name: string;       // Nhập môn lập trình
  credits: number;
  teacherId: string;
  semester: string;   // e.g. HK1 2025-2026
  room: string;
  schedule: string;   // e.g. T2,T4 07:30-09:00
}

export interface Enrollment {
  id: string;
  studentId: string;
  courseId: string;
  enrolledAt: string; // ISO Date
}

export interface ClassSession {
  id: string;
  courseId: string;
  date: string;       // ISO Date YYYY-MM-DD
  startTime: string;  // e.g. 07:30
  endTime: string;    // e.g. 09:00
  status: 'scheduled' | 'completed' | 'cancelled';
}

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  timestamp: string;  // Khi nào điểm danh
  note?: string;
}
