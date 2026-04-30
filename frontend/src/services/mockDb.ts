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
  { id: 's4', studentId: 'SV004', name: 'Phạm Trí Dũng', email: 'dung.pt@eiu.edu.vn', role: 'student', major: 'Kỹ thuật phần mềm', className: 'CNTT-K20' },
  { id: 's5', studentId: 'SV005', name: 'Hoàng Ánh Ngọc', email: 'ngoc.ha@eiu.edu.vn', role: 'student', major: 'Quản trị kinh doanh', className: 'QTKD-K22' },
  { id: 's6', studentId: 'SV006', name: 'Vũ Đức Minh', email: 'minh.vd@eiu.edu.vn', role: 'student', major: 'Kỹ thuật phần mềm', className: 'CNTT-K20' },
  { id: 's7', studentId: 'SV007', name: 'Đặng Mai Phương', email: 'phuong.dm@eiu.edu.vn', role: 'student', major: 'Ngôn ngữ Anh', className: 'NNA-K21' },
  { id: 's8', studentId: 'SV008', name: 'Bùi Quang Hải', email: 'hai.bq@eiu.edu.vn', role: 'student', major: 'Khoa học máy tính', className: 'CNTT-K20' },
  { id: 's9', studentId: 'SV009', name: 'Ngô Thanh Thảo', email: 'thao.nt@eiu.edu.vn', role: 'student', major: 'Quản trị kinh doanh', className: 'QTKD-K22' },
];

export const dbCourses: Course[] = [
  { id: 'c1', courseCode: 'CS101', name: 'Nhập môn lập trình', credits: 3, teacherId: 't1', semester: 'HK1 2025-2026', room: 'A201', schedule: 'T2,T4 07:30-09:00' },
  { id: 'c2', courseCode: 'CS201', name: 'Cấu trúc dữ liệu', credits: 4, teacherId: 't1', semester: 'HK1 2025-2026', room: 'A202', schedule: 'T3,T5 09:30-11:00' },
  { id: 'c3', courseCode: 'EN101', name: 'Tiếng Anh giao tiếp 1', credits: 2, teacherId: 't2', semester: 'HK1 2025-2026', room: 'B101', schedule: 'T6 13:00-15:30' },
];

export const dbEnrollments: Enrollment[] = [
  { id: 'e1', studentId: 's1', courseId: 'c1', enrolledAt: '2025-08-15T00:00:00Z' },
  { id: 'e2', studentId: 's1', courseId: 'c2', enrolledAt: '2025-08-15T00:00:00Z' },
  { id: 'e3', studentId: 's2', courseId: 'c1', enrolledAt: '2025-08-16T00:00:00Z' },
  { id: 'e4', studentId: 's3', courseId: 'c3', enrolledAt: '2025-08-17T00:00:00Z' },
  { id: 'e5', studentId: 's3', courseId: 'c1', enrolledAt: '2025-08-17T00:00:00Z' },
  { id: 'e6', studentId: 's4', courseId: 'c1', enrolledAt: '2025-08-18T00:00:00Z' },
  { id: 'e7', studentId: 's4', courseId: 'c2', enrolledAt: '2025-08-18T00:00:00Z' },
  { id: 'e8', studentId: 's6', courseId: 'c1', enrolledAt: '2025-08-18T00:00:00Z' },
  { id: 'e9', studentId: 's8', courseId: 'c1', enrolledAt: '2025-08-18T00:00:00Z' },
  { id: 'e10', studentId: 's7', courseId: 'c3', enrolledAt: '2025-08-19T00:00:00Z' },
];

export const dbSessions: ClassSession[] = [
  { id: 'sess1_c1', courseId: 'c1', date: '2026-04-01', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess2_c1', courseId: 'c1', date: '2026-04-03', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess3_c1', courseId: 'c1', date: '2026-04-08', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess4_c1', courseId: 'c1', date: '2026-04-10', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess5_c1', courseId: 'c1', date: '2026-04-15', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess6_c1', courseId: 'c1', date: '2026-04-17', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess7_c1', courseId: 'c1', date: '2026-04-22', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess8_c1', courseId: 'c1', date: '2026-04-24', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess9_c1', courseId: 'c1', date: '2026-04-29', startTime: '07:30', endTime: '09:00', status: 'completed' },
  { id: 'sess10_c1', courseId: 'c1', date: '2026-05-01', startTime: '07:30', endTime: '09:00', status: 'scheduled' },
];

export const dbAttendanceRecords: AttendanceRecord[] = [];

// Helper to auto-generate records for testing
const generateRecords = () => {
  const studentsInC1 = ['s1', 's2', 's3', 's4', 's6', 's8'];
  const dates = ['2026-04-01', '2026-04-03', '2026-04-08', '2026-04-10', '2026-04-15', '2026-04-17', '2026-04-22', '2026-04-24', '2026-04-29'];
  let idCounter = 1;
  dates.forEach((date, index) => {
    const sessionId = `sess${index + 1}_c1`;
    studentsInC1.forEach(studentId => {
      // Create some random absents/lates
      // Make s4 absent a lot to trigger warning
      let status: 'present' | 'late' | 'absent' = 'present';
      let r = Math.random();
      
      if (studentId === 's4') {
        if (r < 0.5) status = 'absent';
        else if (r < 0.8) status = 'late';
      } else if (studentId === 's2') {
        if (r < 0.2) status = 'absent';
        else if (r < 0.4) status = 'late';
      } else {
        if (r < 0.05) status = 'absent';
        else if (r < 0.15) status = 'late';
      }
      
      if (status !== 'absent' || Math.random() > 0.5) { 
        // sometimes absent means no record, sometimes it's explicitly marked absent
        dbAttendanceRecords.push({
          id: `att${idCounter++}`,
          sessionId: sessionId,
          studentId: studentId,
          status: status,
          timestamp: `${date}T07:${Math.floor(Math.random() * 45 + 15)}:00Z`
        });
      }
    });
  });
};
generateRecords();
