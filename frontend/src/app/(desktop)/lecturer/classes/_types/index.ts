export interface LecturerClassItem {
  id: string;
  name: string;
  subject: string;
  room: string;
  schedule: string;
  time: string;
  enrollmentCount: number;
  attendanceRate: number;
  semester: string;
  status: 'active' | 'completed';
}
