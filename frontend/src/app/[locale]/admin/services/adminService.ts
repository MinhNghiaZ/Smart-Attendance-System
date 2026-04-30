import { dbCourses, dbStudents, dbTeachers, dbEnrollments, dbSessions, dbAttendanceRecords } from '@/services/mockDb';
import type { Course, Student, ClassSession, AttendanceRecord, Teacher } from '@/types/models';

export const adminService = {
  // Lấy tất cả các lớp học phần
  getAllCourses: async (): Promise<(Course & { teacherName: string; studentCount: number })[]> => {
    return dbCourses.map(course => {
      const teacher = dbTeachers.find(t => t.id === course.teacherId);
      const studentCount = dbEnrollments.filter(e => e.courseId === course.id).length;
      return {
        ...course,
        teacherName: teacher?.name || 'Unknown',
        studentCount
      };
    });
  },

  // Lấy danh sách sinh viên của một lớp cụ thể
  getCourseStudents: async (courseId: string): Promise<Student[]> => {
    const studentIds = dbEnrollments.filter(e => e.courseId === courseId).map(e => e.studentId);
    return dbStudents.filter(s => studentIds.includes(s.id));
  },

  // Lấy tất cả các buổi học của một lớp
  getCourseSessions: async (courseId: string): Promise<ClassSession[]> => {
    return dbSessions.filter(s => s.courseId === courseId).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  },

  // Lấy dữ liệu điểm danh của một lớp (trả về map: sessionId -> studentId -> status)
  getCourseAttendance: async (courseId: string) => {
    const sessions = dbSessions.filter(s => s.courseId === courseId);
    const sessionIds = sessions.map(s => s.id);
    const records = dbAttendanceRecords.filter(r => sessionIds.includes(r.sessionId));
    
    // Tạo cấu trúc dữ liệu dạng bảng 2 chiều: Map<studentId, Map<sessionId, status>>
    const matrix: Record<string, Record<string, string>> = {};
    
    records.forEach(record => {
      if (!matrix[record.studentId]) {
        matrix[record.studentId] = {};
      }
      matrix[record.studentId][record.sessionId] = record.status;
    });

    return matrix;
  },

  // Lấy thống kê tổng quan cho Dashboard
  getDashboardStats: async () => {
    const totalStudents = dbStudents.length;
    const totalTeachers = dbTeachers.length;
    const totalCourses = dbCourses.length;
    
    const today = new Date().toISOString().split('T')[0];
    const todaySessions = dbSessions.filter(s => s.date === today);
    const todaySessionIds = todaySessions.map(s => s.id);
    const todayRecords = dbAttendanceRecords.filter(r => todaySessionIds.includes(r.sessionId));

    const presentCount = todayRecords.filter(r => r.status === 'present').length;
    const absentCount = todayRecords.filter(r => r.status === 'absent').length;
    const lateCount = todayRecords.filter(r => r.status === 'late').length;

    const totalRecords = dbAttendanceRecords.length;
    const totalPresent = dbAttendanceRecords.filter(r => r.status === 'present' || r.status === 'late').length;
    const attendanceRate = totalRecords > 0 ? totalPresent / totalRecords : 0;

    // Dummy chart data
    const mockDailyAttendance = [
      { date: '2026-04-20', present: 142, absent: 18, late: 8, total: 168 },
      { date: '2026-04-21', present: 138, absent: 22, late: 8, total: 168 },
      { date: '2026-04-22', present: 150, absent: 12, late: 6, total: 168 },
      { date: '2026-04-23', present: 145, absent: 15, late: 8, total: 168 },
      { date: '2026-04-24', present: 148, absent: 14, late: 6, total: 168 },
      { date: '2026-04-25', present: 140, absent: 20, late: 8, total: 168 },
      { date: '2026-04-26', present: 135, absent: 25, late: 8, total: 168 },
    ];

    const mockCourseDistribution = [
      { name: 'Công nghệ thông tin', value: 450 },
      { name: 'Kinh tế & Quản lý', value: 320 },
      { name: 'Ngoại ngữ', value: 280 },
      { name: 'Kỹ thuật', value: 210 },
      { name: 'Khoa học cơ bản', value: 150 },
    ];

    return {
      totalStudents,
      totalTeachers,
      totalCourses,
      todayAttendance: presentCount + lateCount,
      absentToday: absentCount,
      attendanceRate,
      mockDailyAttendance,
      mockCourseDistribution
    };
  },

  // Quản lý sinh viên
  createStudent: async (studentData: Partial<Student>) => {
    const newStudent: Student = {
      id: `s${dbStudents.length + 1}`,
      studentId: studentData.studentId || `SV00${dbStudents.length + 1}`,
      name: studentData.name || 'New Student',
      email: studentData.email || 'student@eiu.edu.vn',
      role: 'student',
      major: studentData.major || 'Unknown',
      className: studentData.className || 'Unknown',
    };
    dbStudents.push(newStudent);
    return newStudent;
  },

  resetStudentPassword: async (studentId: string) => {
    // Mock success
    return { success: true, message: 'Password reset successfully for ' + studentId };
  },

  // Quản lý giảng viên
  getTeachersWithCourses: async (): Promise<(Teacher & { courseList: string[] })[]> => {
    return dbTeachers.map(teacher => {
      const courses = dbCourses.filter(c => c.teacherId === teacher.id).map(c => c.name);
      return {
        ...teacher,
        courseList: courses
      };
    });
  },

  createTeacher: async (teacherData: Partial<Teacher>) => {
    const newTeacher: Teacher = {
      id: `t${dbTeachers.length + 1}`,
      teacherId: teacherData.teacherId || `GV00${dbTeachers.length + 1}`,
      name: teacherData.name || 'New Teacher',
      email: teacherData.email || 'teacher@eiu.edu.vn',
      role: 'teacher',
      department: teacherData.department || 'Unknown',
    };
    dbTeachers.push(newTeacher);
    return newTeacher;
  },

  resetTeacherPassword: async (teacherId: string) => {
    // Mock success
    return { success: true, message: 'Password reset successfully for ' + teacherId };
  },

  // Cập nhật điểm danh thủ công
  updateAttendanceStatus: async (sessionId: string, studentId: string, newStatus: string) => {
    const record = dbAttendanceRecords.find(r => r.sessionId === sessionId && r.studentId === studentId);
    if (record) {
      record.status = newStatus as 'present' | 'absent' | 'late';
    } else {
      // Create new record
      dbAttendanceRecords.push({
        id: `att_${Date.now()}`,
        sessionId,
        studentId,
        status: newStatus as 'present' | 'absent' | 'late',
        timestamp: new Date().toISOString()
      });
    }
    return { success: true };
  }
};
