import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Subject, Room, Semester, PaginatedResponse } from '@/lib/types/api';

export function useSubjects(page = 1, limit = 100, search?: string) {
  return useQuery({
    queryKey: ['subjects', { page, limit, search }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (search) params.append('search', search);
      const response = await apiClient.get<PaginatedResponse<Subject>>(`/subjects?${params.toString()}`);
      return response.data;
    },
  });
}

export function useCreateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { code: string; name: string; credit: number; description?: string }) => {
      const res = await apiClient.post<Subject>('/subjects', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
    },
  });
}

export function useUpdateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ subjectId, data }: { subjectId: string; data: Partial<Subject> }) => {
      const res = await apiClient.patch<Subject>(`/subjects/${subjectId}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
    },
  });
}

export function useDeleteSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (subjectId: string) => {
      const res = await apiClient.delete(`/subjects/${subjectId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
    },
  });
}

export function useRooms(page = 1, limit = 100, search?: string) {
  return useQuery({
    queryKey: ['rooms', { page, limit, search }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (search) params.append('search', search);
      const response = await apiClient.get<PaginatedResponse<Room>>(`/rooms?${params.toString()}`);
      return response.data;
    },
  });
}

export function useCreateRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { room: string; building: string; floor?: number; latitude: number; longitude: number; radius?: number }) => {
      const res = await apiClient.post<Room>('/rooms', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useUpdateRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ roomId, data }: { roomId: string; data: Partial<Room> }) => {
      const res = await apiClient.patch<Room>(`/rooms/${roomId}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useDeleteRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (roomId: string) => {
      const res = await apiClient.delete(`/rooms/${roomId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
  });
}

export function useSemesters() {
  return useQuery({
    queryKey: ['semesters'],
    queryFn: async () => {
      const response = await apiClient.get<PaginatedResponse<Semester>>('/semesters');
      return response.data;
    },
  });
}

export function useCreateSemester() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { code?: string; semesterName: string; semesterStartDate: string; semesterEndDate: string }) => {
      const res = await apiClient.post<Semester>('/semesters', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['semesters'] });
    },
  });
}

export function useUpdateSemester() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ semesterId, data }: { semesterId: string; data: Partial<Semester> }) => {
      const res = await apiClient.patch<Semester>(`/semesters/${semesterId}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['semesters'] });
    },
  });
}

export function useUpdateSemesterStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ semesterId, isActive }: { semesterId: string; isActive: boolean }) => {
      const res = await apiClient.patch(`/semesters/${semesterId}/status`, { isActive });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['semesters'] });
    },
  });
}

export function useDeleteSemester() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (semesterId: string) => {
      const res = await apiClient.delete(`/semesters/${semesterId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['semesters'] });
    },
  });
}
