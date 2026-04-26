import { Admin, Teacher, Student, Course, Enrollment, ClassSession, AttendanceRecord } from '@/types/models';

export const dbAdmins: Admin[] = [
  { id: 'admin1', name: 'Admin Nguyễn', email: 'admin@eiu.edu.vn', role: 'admin' },
];

export const dbTeachers: Teacher[] = [
  { id: 't1', teacherId: 'GV001', name: 'TS. Nguyễn Văn Hùng', email: 'hung.nv@eiu.edu.vn', role: 'teacher', department: 'Khoa CNTT' },
  { id: 't2', teacherId: 'GV002', name: 'ThS. Trần Thị Mai', email: 'mai.tt@eiu.edu.vn', role: 'teacher', department: 'Khoa Ngoại Ngữ' },
];

export const dbStudents: Student[] = [
  { id: 's1', studentId: 'SV001', name: 'Nguyễn Văn An', email: 'an.nv@eiu.edu.vn', role: 'student', major: 'Kỹ thuật phần mềm', className: 'CNTT-K20' },
  { id: 's2', studentId: 'SV002', name: 'Lê Hoàng Bách', email: 'bach.lh@eiu.edu.vn', role: 'student', major: 'Khoa học máy tính', className: 'CNTT-K20' },
  { id: 's3', studentId: 'SV003', name: 'Trần Thị Cúc', email: 'cuc.tt@eiu.edu.vn', role: 'student', major: 'Ngôn ngữ Anh', className: 'NNA-K21' },
];

export const dbCourses: Course[] = [
  { id: 'c1', courseCode: 'CS101', name: 'Nhập môn lập trình', credits: 3, teacherId: 't1', semester: 'HK1 2025-2026', room: 'A201', schedule: 'T2,T4 07:30-09:00' },
  { id: 'c2', courseCode: 'CS201', name: 'Cấu trúc dữ liệu', credits: 4, teacherId: 't1', semester: 'HK1 2025-2026', room: 'A202', schedule: 'T3,T5 09:30-11:00' },
  { id: 'c3', courseCode: 'EN101', name: 'Tiếng Anh giao tiếp 1', credits: 2, teacherId: 't2', semester: 'HK1 2025-2026', room: 'B101', schedule: 'T6 13:00-15:30' },
];

export const dbEnrollments: Enrollment[] = [
  // An (s1) học Nhập môn lập trình (c1) và Cấu trúc dữ liệu (c2)
  { id: 'e1', studentId: 's1', courseId: 'c1', enrolledAt: '2025-08-15T00:00:00Z' },
  { id: 'e2', studentId: 's1', courseId: 'c2', enrolledAt: '2025-08-15T00:00:00Z' },
  // Bách (s2) học Nhập môn lập trình (c1)
  { id: 'e3', studentId: 's2', courseId: 'c1', enrolledAt: '2025-08-16T00:00:00Z' },
  // Cúc (s3) học Tiếng Anh (c3) và Nhập môn lập trình (c1 - học ghép)
  { id: 'e4', studentId: 's3', courseId: 'c3', enrolledAt: '2025-08-17T00:00:00Z' },
  { id: 'e5', studentId: 's3', courseId: 'c1', enrolledAt: '2025-08-17T00:00:00Z' },
];

export const dbSessions: ClassSession[] = [
  // Sessions cho Nhập môn lập trình (c1)
  { id: 'sess1_c1', courseId: 'c1', date: '2026-04-26', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess2_c1', courseId: 'c1', date: '2026-04-27', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess3_c1', courseId: 'c1', date: '2026-04-28', startTime: '07:30', endTime: '09:00', status: 'scheduled' },
  // Sessions cho Tiếng Anh (c3)
  { id: 'sess1_c3', courseId: 'c3', date: '2026-04-26', startTime: '13:00', endTime: '15:30', status: 'completed' },
];

export const dbAttendanceRecords: AttendanceRecord[] = [
  // Điểm danh buổi 1 của c1 (01/09)
  { id: 'att1', sessionId: 'sess1_c1', studentId: 's1', status: 'present', timestamp: '2025-09-01T07:35:00Z' },
  { id: 'att2', sessionId: 'sess1_c1', studentId: 's2', status: 'late', timestamp: '2025-09-01T07:50:00Z' },
  { id: 'att3', sessionId: 'sess1_c1', studentId: 's3', status: 'absent', timestamp: '2025-09-01T09:00:00Z' },
  
  // Điểm danh buổi 2 của c1 (03/09)
  { id: 'att4', sessionId: 'sess2_c1', studentId: 's1', status: 'present', timestamp: '2025-09-03T07:31:00Z' },
  { id: 'att5', sessionId: 'sess2_c1', studentId: 's2', status: 'present', timestamp: '2025-09-03T07:33:00Z' },
  { id: 'att6', sessionId: 'sess2_c1', studentId: 's3', status: 'present', timestamp: '2025-09-03T07:40:00Z' },

  // Điểm danh buổi 1 của c3 (05/09)
  { id: 'att7', sessionId: 'sess1_c3', studentId: 's3', status: 'present', timestamp: '2025-09-05T13:05:00Z' },
];
