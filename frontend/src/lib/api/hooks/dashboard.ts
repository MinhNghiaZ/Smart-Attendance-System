import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface AdminStats {
  totalUsers: number;
  totalClasses: number;
  totalRooms: number;
  activeSemesters: number;
}

export interface LecturerStats {
  totalClasses: number;
  todaySessions: number;
  averageAttendanceRate: number;
}

export interface StudentStats {
  enrolledClasses: number;
  totalAbsences: number;
  attendanceRate: number;
  warningClasses: number; // Lớp có nguy cơ cấm thi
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

export function useLecturerStats() {
  return useQuery({
    queryKey: ['dashboard-stats', 'lecturer'],
    queryFn: async () => {
      const response = await apiClient.get<LecturerStats>('/dashboard/lecturer-stats');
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
