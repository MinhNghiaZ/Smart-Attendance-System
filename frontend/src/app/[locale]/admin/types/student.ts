export interface Student {
  id: string;
  studentId: string;    // Mã sinh viên (e.g. SV001)
  name: string;
  email: string;
  phone: string;
  class: string;        // e.g. CNTT-K20
  department: string;   // e.g. Khoa CNTT
  avatar: string;
  enrolledCourses: string[]; // course IDs
  attendanceRate: number;    // percentage
  status: 'active' | 'inactive' | 'suspended';
}
