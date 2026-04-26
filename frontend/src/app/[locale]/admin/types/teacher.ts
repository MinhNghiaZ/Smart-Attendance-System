export interface Teacher {
  id: string;
  teacherId: string;    // Mã giáo viên
  name: string;
  email: string;
  phone: string;
  department: string;
  avatar: string;
  courses: string[];    // course IDs
  status: 'active' | 'inactive';
}
