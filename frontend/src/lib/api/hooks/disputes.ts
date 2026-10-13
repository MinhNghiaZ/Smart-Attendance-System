import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { Dispute, PaginatedResponse } from '@/lib/types/api';

export function useDisputes(page = 1, limit = 10, status?: Dispute['status']) {
  return useQuery({
    queryKey: ['disputes', { page, limit, status }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (status) params.append('status', status);
      const response = await apiClient.get<PaginatedResponse<Dispute>>(`/disputes?${params.toString()}`);
      return response.data;
    },
  });
}

export function useSubmitDispute() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (payload: { attendanceId: string; reason: string; evidence?: File }) => {
      if (payload.evidence) {
        const response = await apiClient.upload<Dispute>('/disputes', {
          attendanceId: payload.attendanceId,
          reason: payload.reason,
          evidence: payload.evidence,
        });
        return response.data;
      } else {
        const response = await apiClient.post<Dispute>('/disputes', payload);
        return response.data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['disputes'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-history'] });
    },
  });
}

export function useResolveDispute() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({
      id,
      status,
      lecturerNote,
    }: {
      id: string;
      status: 'APPROVED' | 'REJECTED';
      lecturerNote?: string;
    }) => {
      const response = await apiClient.patch<Dispute>(`/disputes/${id}`, {
        status,
        lecturerNote,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['disputes'] });
      queryClient.invalidateQueries({ queryKey: ['session-attendances'] });
    },
  });
}
