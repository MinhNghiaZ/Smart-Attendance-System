import { dbCourses, dbEnrollments, dbSessions, dbAttendanceRecords, dbTeachers } from '@/services/mockDb';
import type { Course, ClassSession, AttendanceRecord } from '@/types/models';

export const studentService = {
  // Lấy danh sách các lớp sinh viên đang học
  getStudentCourses: async (studentId: string): Promise<(Course & { teacherName: string })[]> => {
    const courseIds = dbEnrollments.filter(e => e.studentId === studentId).map(e => e.courseId);
    return dbCourses
      .filter(c => courseIds.includes(c.id))
      .map(course => {
        const teacher = dbTeachers.find(t => t.id === course.teacherId);
        return {
          ...course,
          teacherName: teacher?.name || 'Unknown'
        };
      });
  },

  // Lấy lịch sử điểm danh của sinh viên trong một lớp cụ thể
  getPersonalAttendance: async (studentId: string, courseId: string) => {
    const sessions = dbSessions.filter(s => s.courseId === courseId).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const sessionIds = sessions.map(s => s.id);
    const records = dbAttendanceRecords.filter(r => r.studentId === studentId && sessionIds.includes(r.sessionId));

    // Map record vào session
    return sessions.map(session => {
      const record = records.find(r => r.sessionId === session.id);
      return {
        ...session,
        attendanceStatus: record?.status || null, // null nếu chưa điểm danh
        timestamp: record?.timestamp || null,
      };
    });
  }
};
