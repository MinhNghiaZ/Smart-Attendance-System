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


export function useVerify2FA() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { tempToken: string; otp: string }) => {
      const response = await apiClient.post<{
        message: string;
        userId: string;
        role: string;
        hasRegisteredFace: boolean;
      }>('/auth/2fa/verify', data, { skipAuthRedirect: true });
      return response.data;
    },
    onSuccess: (data: any) => {
      if (data?.userId) {
        queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      }
    },
  });
}

export function useResend2FA() {
  return useMutation({
    mutationFn: async (data: { tempToken: string; locale?: string }) => {
      const response = await apiClient.post<{
        success: boolean;
        message: string;
        cooldownSeconds: number;
      }>('/auth/2fa/resend', data, { skipAuthRedirect: true });
      return response.data;
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: async (data: { identifier: string; locale?: string }) => {
      const response = await apiClient.post<{
        success: boolean;
        tempToken?: string;
        maskedEmail?: string;
        message: string;
      }>('/auth/forgot-password', data, { skipAuthRedirect: true });
      return response.data;
    },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: async (data: {
      tempToken: string;
      otp: string;
      newPassword: string;
    }) => {
      const response = await apiClient.post<{
        success: boolean;
        message: string;
      }>('/auth/reset-password', data, { skipAuthRedirect: true });
      return response.data;
    },
  });
}

export function useToggle2FA() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const res = await apiClient.patch<{
        message: string;
        isTwoFactorEnabled: boolean;
      }>('/auth/2fa/toggle', { enabled });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['currentUser'], (old: User | undefined) =>
        old ? { ...old, isTwoFactorEnabled: data.isTwoFactorEnabled } : old,
      );
    },
  });
}
