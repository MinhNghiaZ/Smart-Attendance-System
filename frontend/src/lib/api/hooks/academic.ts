import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Subject, Room, Semester, PaginatedResponse } from '@/lib/types/api';

export function useSubjects(page = 1, limit = 100) {
  return useQuery({
    queryKey: ['subjects', { page, limit }],
    queryFn: async () => {
      const response = await apiClient.get<PaginatedResponse<Subject>>(`/subjects?page=${page}&limit=${limit}`);
      return response.data;
    },
  });
}

export function useRooms(page = 1, limit = 100) {
  return useQuery({
    queryKey: ['rooms', { page, limit }],
    queryFn: async () => {
      const response = await apiClient.get<PaginatedResponse<Room>>(`/rooms?page=${page}&limit=${limit}`);
      return response.data;
    },
  });
}

export function useSemesters() {
  return useQuery({
    queryKey: ['semesters'],
    queryFn: async () => {
      const response = await apiClient.get<Semester[]>('/semesters');
      return response.data;
    },
  });
}
