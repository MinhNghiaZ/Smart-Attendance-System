export interface User {
  id: string;
  name: string;
  mssv: string;
  email: string;
  role: 'student' | 'lecturer';
  status: 'active' | 'disabled';
  faceImages: number;
  faceRequired: number;
  attendanceRate: number;
  enrolledSubjects: string[];
  lastActive: string;
  avatar: string;
}
