export interface SubjectAttendance {
  code: string;
  name: string;
  present: number;
  absent: number;
  total: number;
  note?: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  detail: string;
  timestamp: string;
  type: 'login' | 'attendance' | 'system' | 'enrollment' | 'face';
}

export interface User {
  id: string;
  name: string;
  mssv: string;
  email: string;
  role: 'student' | 'lecturer' | 'admin';
  status: 'active' | 'disabled';
  faceImages: number;
  faceRequired: number;
  attendanceRate: number;
  enrolledSubjects: string[];
  subjectAttendance?: SubjectAttendance[];
  assignedSubjects?: string[];
  activityLogs?: ActivityLog[];
  lastActive: string;
  avatar: string;
}
