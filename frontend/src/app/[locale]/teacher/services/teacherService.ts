import { dbCourses, dbStudents, dbEnrollments, dbSessions, dbAttendanceRecords } from '@/services/mockDb';
import type { Course, Student, ClassSession, AttendanceRecord } from '@/types/models';

export const teacherService = {
  // Lấy các lớp do giảng viên này phụ trách
  getTeacherCourses: async (teacherId: string): Promise<(Course & { studentCount: number })[]> => {
    return dbCourses
      .filter(course => course.teacherId === teacherId)
      .map(course => {
        const studentCount = dbEnrollments.filter(e => e.courseId === course.id).length;
        return { ...course, studentCount };
      });
  },

  // Lấy danh sách sinh viên của lớp
  getCourseStudents: async (courseId: string): Promise<Student[]> => {
    const studentIds = dbEnrollments.filter(e => e.courseId === courseId).map(e => e.studentId);
    return dbStudents.filter(s => studentIds.includes(s.id));
  },

  // Lấy các buổi học của lớp
  getCourseSessions: async (courseId: string): Promise<ClassSession[]> => {
    return dbSessions.filter(s => s.courseId === courseId).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  },

  // Cập nhật điểm danh (giả lập)
  submitAttendance: async (sessionId: string, studentId: string, status: 'present' | 'absent' | 'late') => {
    // Trong thực tế sẽ gọi API PUT/POST. 
    // Mock này sẽ cập nhật mảng local (nếu muốn).
    console.log(`Điểm danh cho session ${sessionId}, SV: ${studentId} -> ${status}`);
    return true;
  }
};
