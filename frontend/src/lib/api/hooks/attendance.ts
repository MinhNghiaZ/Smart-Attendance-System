import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { AttendanceRecord } from '@/lib/types/api';

export interface CheckInPayload {
  sessionId: string;
  image: File | string; // Base64 hoặc File
  latitude?: number;
  longitude?: number;
}

export function useCheckIn() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (payload: CheckInPayload) => {
      const response = await apiClient.upload<{ success: boolean; record: AttendanceRecord }>(
        '/attendance/check-in',
        payload as unknown as Record<string, File | Blob | string>
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['attendance-history'] });
      queryClient.invalidateQueries({ queryKey: ['session-attendances', variables.sessionId] });
    },
  });
}

export function useSessionAttendances(sessionId: string) {
  return useQuery({
    queryKey: ['session-attendances', sessionId],
    queryFn: async () => {
      const response = await apiClient.get<AttendanceRecord[]>(`/attendance/sessions/${sessionId}`);
      return response.data;
    },
    enabled: !!sessionId,
  });
}

export function useAttendanceHistory(classId?: string) {
  return useQuery({
    queryKey: ['attendance-history', { classId }],
    queryFn: async () => {
      const url = classId ? `/attendance/history?classId=${classId}` : '/attendance/history';
      const response = await apiClient.get<AttendanceRecord[]>(url);
      return response.data;
    },
  });
}

export function useRegisterFace() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (image: File | Blob) => {
      const response = await apiClient.upload<{ success: boolean }>('/biometrics/register', { file: image });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
    },
  });
}
export function useDeleteBiometricData() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (studentId: string) => {
      await apiClient.delete(`/biometrics/${studentId}`);
    },
    onSuccess: (_, studentId) => {
      // Invalidate relevant queries (e.g., student lists, profiles)
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      // You might also want to invalidate specific user queries if they exist
    },
  });
}

export function useStudentAttendanceHistory() {
  return useQuery({
    queryKey: ['attendance-history'],
    queryFn: async () => {
      const response = await apiClient.get<any[]>('/attendance/history');
      return response.data;
    },
  });
}
