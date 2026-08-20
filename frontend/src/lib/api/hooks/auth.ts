import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { User } from '@/lib/types/api';

export function useLogin() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (credentials: Record<string, any>) => {
      const response = await apiClient.post<{ token: string; user: User }>('/auth/login', credentials, { skipAuthRedirect: true });
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['currentUser'], data.user);
    },
  });
}

export function useGoogleLoginMutation() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (credentials: { token: string }) => {
      const response = await apiClient.post<{ token: string; user: User }>('/auth/google', credentials, { skipAuthRedirect: true });
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['currentUser'], data.user);
    },
  });
}

export function useCurrentUser() {
  return useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      const response = await apiClient.get<User>('/auth/me', { skipAuthRedirect: true });
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async () => {
      await apiClient.post('/auth/logout');
    },
    onSettled: () => {
      queryClient.clear();
      window.location.href = '/login';
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: async (data: { currentPassword: string; newPassword: string }) => {
      const response = await apiClient.post<{ message: string }>('/auth/change-password', data);
      return response.data;
    },
  });
}
