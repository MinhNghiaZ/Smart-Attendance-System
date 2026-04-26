export interface Course {
  id: string;
  courseId: string;     // Mã môn học (e.g. CS101)
  name: string;
  teacherId: string;
  teacherName: string;
  schedule: string;     // e.g. "T2,T4 07:30-09:00"
  room: string;
  credits: number;
  studentCount: number;
  department: string;
  semester: string;     // e.g. "HK1 2025-2026"
  status: 'active' | 'completed' | 'upcoming';
}
