import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface AdminStats {
  totalClasses: number;
  totalStudents: number;
  overallAttendanceRate: number;
  activeClassesNow: number;
}

export interface ActiveClassItem {
  sessionId: string;
  sectionId: string;
  courseCode: string;
  courseName: string;
  roomCode: string;
  building: string;
  lecturerName: string;
  scheduleTime: string;
  status: 'ongoing' | 'upcoming' | 'completed';
  presentCount: number;
  totalEnrolled: number;
  attendanceRatio: string;
  progressPercentage: number;
}

export interface LecturerStats {
  assignedClassesCount: number;
  totalStudentsCount: number;
  averageAttendanceRate: number;
  todaySessionsCount: number;
}

export interface LecturerTodaySession {
  sessionId: string;
  sectionId: string;
  courseCode: string;
  courseName: string;
  roomCode: string;
  building: string;
  timeRange: string;
  startTime: string;
  endTime: string;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  presentCount: number;
  totalEnrolled: number;
  attendanceRatio: string;
  progressPercentage: number;
  validations: { networkEnabled: boolean; gpsEnabled: boolean; faceEnabled: boolean };
}

export interface AtRiskCourse {
  sectionId: string;
  subjectCode: string;
  subjectName: string;
  absentRate: number;
  warning: string;
}

export interface StudentStats {
  enrolledCoursesCount: number;
  overallAttendanceRate: number;
  totalPresent: number;
  totalLate: number;
  totalAbsent: number;
  totalExcused: number;
  atRiskCoursesCount: number;
  atRiskCourses: AtRiskCourse[];
}

export function useAdminStats() {
  return useQuery({
    queryKey: ['dashboard-stats', 'admin'],
    queryFn: async () => {
      const response = await apiClient.get<AdminStats>('/dashboard/admin-stats');
      return response.data;
    },
  });
}

export function useAdminActiveClasses() {
  return useQuery({
    queryKey: ['dashboard-active-classes', 'admin'],
    queryFn: async () => {
      const response = await apiClient.get<ActiveClassItem[]>('/dashboard/admin/active-classes');
      return response.data;
    },
    refetchInterval: 30000,
  });
}

export function useLecturerStats() {
  return useQuery({
    queryKey: ['dashboard-stats', 'lecturer'],
    queryFn: async () => {
      const response = await apiClient.get<LecturerStats>('/dashboard/lecturer-stats');
      return response.data;
    },
  });
}

export function useLecturerTodaySessions() {
  return useQuery({
    queryKey: ['dashboard-today-sessions', 'lecturer'],
    queryFn: async () => {
      const response = await apiClient.get<LecturerTodaySession[]>('/dashboard/lecturer/today-sessions');
      return response.data;
    },
  });
}

export function useStudentStats() {
  return useQuery({
    queryKey: ['dashboard-stats', 'student'],
    queryFn: async () => {
      const response = await apiClient.get<StudentStats>('/dashboard/student-stats');
      return response.data;
    },
  });
}
