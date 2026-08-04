import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { ClassSection, ClassSession, PaginatedResponse } from '@/lib/types/api';

export function useClasses(page = 1, limit = 10, filters?: { semesterId?: string }) {
  return useQuery({
    queryKey: ['classes', { page, limit, ...filters }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (filters?.semesterId) params.append('semesterId', filters.semesterId);
      const response = await apiClient.get<PaginatedResponse<ClassSection>>(`/classes?${params.toString()}`);
      return response.data;
    },
  });
}

export function useClassDetails(classId: string) {
  return useQuery({
    queryKey: ['class', classId],
    queryFn: async () => {
      const response = await apiClient.get<ClassSection>(`/classes/${classId}`);
      return response.data;
    },
    enabled: !!classId,
  });
}

export function useClassSessions(classId: string) {
  return useQuery({
    queryKey: ['class-sessions', classId],
    queryFn: async () => {
      const response = await apiClient.get<ClassSession[]>(`/classes/${classId}/sessions`);
      return response.data;
    },
    enabled: !!classId,
  });
}

export function useStudentEnrollments() {
  return useQuery({
    queryKey: ['enrollments'],
    queryFn: async () => {
      const response = await apiClient.get<ClassSection[]>('/student/enrollments');
      return response.data;
    },
  });
}
