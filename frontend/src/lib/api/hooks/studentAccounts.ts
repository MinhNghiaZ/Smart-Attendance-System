import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export function useCreateStudentAccount() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: {
      fullName: string;
      email: string;
      username: string;
      sectionId: string;
    }) => {
      const response = await apiClient.post<{ message: string; temporaryPassword?: string; student: any }>(`/students/accounts`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lecturer-students'] });
    },
  });
}

export function useResetStudentPassword() {
  return useMutation({
    mutationFn: async (studentId: string) => {
      const response = await apiClient.post<{ message: string; temporaryPassword?: string }>(`/students/${studentId}/reset-password`);
      return response.data;
    },
  });
}
