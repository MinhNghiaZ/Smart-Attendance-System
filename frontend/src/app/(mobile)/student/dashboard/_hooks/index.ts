import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import type { TodaySession } from '../_types';

export function useTodaySessions() {
  return useQuery({
    queryKey: ['todaySessions'],
    queryFn: async () => {
      const response = await apiClient.get<TodaySession[]>('/attendance/sessions/today');
      return response.data;
    },
    staleTime: 0, // Luôn refetch để phản ánh ngay khi giảng viên override thủ công
    refetchOnWindowFocus: true, // Auto refetch khi user quay lại app
  });
}
