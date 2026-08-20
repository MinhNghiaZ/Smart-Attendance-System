import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface AllowedNetworkItem {
  networkId: string;
  networkName: string;
  ipAddress: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PaginatedNetworkResponse {
  data: AllowedNetworkItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export function useNetworks(page = 1, limit = 100, search?: string) {
  return useQuery({
    queryKey: ['networks', { page, limit, search }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (search) params.append('search', search);
      const response = await apiClient.get<PaginatedNetworkResponse>(`/networks?${params.toString()}`);
      return response.data;
    }
  });
}

export function useCreateNetwork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { ipAddress: string; networkName?: string; description?: string }) => {
      const res = await apiClient.post<AllowedNetworkItem>('/networks', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['networks'] });
    }
  });
}

export function useUpdateNetwork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ networkId, data }: { networkId: string; data: Partial<AllowedNetworkItem> }) => {
      const res = await apiClient.patch<AllowedNetworkItem>(`/networks/${networkId}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['networks'] });
    }
  });
}

export function useDeleteNetwork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (networkId: string) => {
      const res = await apiClient.delete(`/networks/${networkId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['networks'] });
    }
  });
}
