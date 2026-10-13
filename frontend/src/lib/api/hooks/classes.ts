import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface SubjectSummary {
  subjectId: string;
  code: string;
  name: string;
  credit: number;
}

export interface LecturerSummary {
  userId: string;
  fullName: string;
  email: string;
}

export interface SemesterSummary {
  semesterId: string;
  semesterName: string;
  code: string | null;
  isActive: boolean;
}

export interface SectionScheduleSummary {
  scheduleId: string;
  roomId: string;
  roomCode: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  startDate: string;
  endDate: string;
}

export interface ClassSectionResponse {
  sectionId: string;
  subject: SubjectSummary;
  semester: SemesterSummary;
  lecturer: LecturerSummary;
  totalSessions?: number;
  completedSessions?: number;
  enrollmentCount?: number;
  roomCode?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ClassSectionDetailResponse extends ClassSectionResponse {
  schedules: SectionScheduleSummary[];
  enrollmentCount: number;
}

export interface PaginatedClassSectionResponse {
  data: ClassSectionResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface SessionAttendanceSummary {
  totalStudents: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  pendingCount: number;
  attendanceRate: number;
}

export interface SessionValidations {
  networkEnabled: boolean;
  gpsEnabled: boolean;
  faceEnabled: boolean;
}

export interface ClassSessionItem {
  sessionId: string;
  date: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  room: string;
  sessionStatus: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  validations: SessionValidations;
  summary: SessionAttendanceSummary;
}

export interface PaginatedClassSessionResponse {
  data: ClassSessionItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// ----------------------------------------------------------------------
// HOOKS
// ----------------------------------------------------------------------

export function useClasses(page = 1, limit = 10, filters?: { semesterId?: string, lecturerId?: string, studentId?: string }) {
  return useQuery({
    queryKey: ['class-sections', { page, limit, ...filters }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (filters?.semesterId) params.append('semesterId', filters.semesterId);
      if (filters?.lecturerId) params.append('lecturerId', filters.lecturerId);
      if (filters?.studentId) params.append('studentId', filters.studentId);
      const response = await apiClient.get<PaginatedClassSectionResponse>(`/class-sections?${params.toString()}`);
      return response.data;
    },
  });
}

export function useClassDetails(sectionId: string) {
  return useQuery({
    queryKey: ['class-section', sectionId],
    queryFn: async () => {
      const response = await apiClient.get<ClassSectionDetailResponse>(`/class-sections/${sectionId}`);
      return response.data;
    },
    enabled: !!sectionId,
  });
}

export function useClassSessions(sectionId: string, page = 1, limit = 100) {
  return useQuery({
    queryKey: ['class-sessions', sectionId, page, limit],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      const response = await apiClient.get<PaginatedClassSessionResponse>(`/class-sections/${sectionId}/sessions?${params.toString()}`);
      return response.data;
    },
    enabled: !!sectionId,
  });
}

export interface StudentAttendanceStats {
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  attendanceRate: number;
}

export interface EnrolledStudentItem {
  enrollmentId?: string;
  studentId: string;
  mssv?: string;
  username?: string;
  name?: string;
  fullName?: string;
  email: string;
  avatarUrl?: string | null;
  faceRegistered?: boolean;
  isActive?: boolean;
  enrolledAt?: string;
  attendanceStats?: StudentAttendanceStats;
  attendanceRate?: number;
}

export interface PaginatedEnrolledStudentResponse {
  data: EnrolledStudentItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export function useClassStudents(sectionId: string, page = 1, limit = 100) {
  return useQuery({
    queryKey: ['class-students', sectionId, page, limit],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      const response = await apiClient.get<PaginatedEnrolledStudentResponse>(`/class-sections/${sectionId}/students?${params.toString()}`);
      return response.data;
    },
    enabled: !!sectionId && sectionId !== 'all',
  });
}

export function useLecturerStudents(sections: { sectionId: string; label: string }[], selectedSectionId: string) {
  return useQuery({
    queryKey: ['lecturer-students', selectedSectionId, sections.map(s => s.sectionId)],
    queryFn: async () => {
      if (!sections || sections.length === 0) return [];

      if (selectedSectionId && selectedSectionId !== 'all') {
        const res = await apiClient.get<PaginatedEnrolledStudentResponse>(`/class-sections/${selectedSectionId}/students?limit=100`);
        const targetSection = sections.find(s => s.sectionId === selectedSectionId);
        return (res.data.data || []).map(stu => {
          const name = stu.name || stu.fullName || '';
          return {
            enrollmentId: stu.enrollmentId,
            sectionId: selectedSectionId,
            id: stu.studentId,
            mssv: stu.mssv || stu.username || '',
            name,
            email: stu.email || '',
            avatar: name ? name.substring(0, 2).toUpperCase() : 'SV',
            className: targetSection?.label || '',
            classId: targetSection?.label.split(' - ')[0] || '',
            faceRegistered: !!stu.faceRegistered,
            attendanceRate: stu.attendanceStats?.attendanceRate ?? stu.attendanceRate ?? 0,
            isActive: stu.isActive ?? true,
          };
        });
      }

      // Fetch all sections
      const results = await Promise.all(
        sections.map(async (sec) => {
          try {
            const res = await apiClient.get<PaginatedEnrolledStudentResponse>(`/class-sections/${sec.sectionId}/students?limit=100`);
            return (res.data.data || []).map(stu => {
              const name = stu.name || stu.fullName || '';
              return {
                enrollmentId: stu.enrollmentId,
                sectionId: sec.sectionId,
                id: stu.studentId,
                mssv: stu.mssv || stu.username || '',
                name,
                email: stu.email || '',
                avatar: name ? name.substring(0, 2).toUpperCase() : 'SV',
                className: sec.label,
                classId: sec.label.split(' - ')[0] || '',
                faceRegistered: !!stu.faceRegistered,
                attendanceRate: stu.attendanceStats?.attendanceRate ?? stu.attendanceRate ?? 0,
                isActive: stu.isActive ?? true,
              };
            });
          } catch {
            return [];
          }
        })
      );

      return results.flat();
    },
    enabled: sections.length > 0,
  });
}

export function useCreateClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { subjectId: string; semesterId: string; lecturerId: string }) => {
      const res = await apiClient.post<{ sectionId: string }>('/class-sections', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['class-sections'] });
    },
  });
}

export function useCreateSectionSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      sectionId: string;
      roomId: string;
      dayOfWeek: string;
      startTime: string;
      endTime: string;
      startDate: string;
      endDate: string;
    }) => {
      const res = await apiClient.post<{ scheduleId: string }>('/section-schedules', data);
      const scheduleId = res.data.scheduleId;
      // Auto-generate sessions for this recurring schedule
      await apiClient.post(`/section-schedules/${scheduleId}/generate-sessions`);
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['class-section', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-sessions', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-sections'] });
    },
  });
}

export function useEnrollStudents() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sectionId, studentIds }: { sectionId: string; studentIds: string[] }) => {
      const res = await apiClient.post(`/class-sections/${sectionId}/enrollments`, { studentIds });
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['class-students', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-section', variables.sectionId] });
    },
  });
}

export function useUnenrollStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sectionId, studentId }: { sectionId: string; studentId: string }) => {
      const res = await apiClient.delete(`/class-sections/${sectionId}/enrollments/${studentId}`);
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['class-students', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-section', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-sessions', variables.sectionId] });
    },
  });
}

export function useDeleteSectionSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ scheduleId, sectionId }: { scheduleId: string; sectionId: string }) => {
      const res = await apiClient.delete(`/section-schedules/${scheduleId}`);
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['class-section', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-sessions', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-sections'] });
    },
  });
}

export function useGenerateSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ scheduleId, sectionId }: { scheduleId: string; sectionId: string }) => {
      const res = await apiClient.post(`/section-schedules/${scheduleId}/generate-sessions`);
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['class-section', variables.sectionId] });
      queryClient.invalidateQueries({ queryKey: ['class-sessions', variables.sectionId] });
    },
  });
}

export function useUpdateClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sectionId, data }: { sectionId: string; data: { lecturerId?: string } }) => {
      const res = await apiClient.patch(`/class-sections/${sectionId}`, data);
      return res.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['class-sections'] });
      queryClient.invalidateQueries({ queryKey: ['class-section', variables.sectionId] });
    },
  });
}

export function useDeleteClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sectionId: string) => {
      const res = await apiClient.delete(`/class-sections/${sectionId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['class-sections'] });
    },
  });
}

export interface ImportStudentDetail {
  rowNumber: number;
  mssv: string;
  fullName: string;
  email: string;
  status: 'created' | 'enrolled' | 'skipped' | 'failed';
  reason?: string;
}

export interface ImportStudentsSummary {
  totalRows: number;
  created: number;
  enrolled: number;
  skipped: number;
  failed: number;
  defaultPasswordNotice: string;
}

export interface ImportStudentsResponse {
  summary: ImportStudentsSummary;
  details: ImportStudentDetail[];
  dryRun: boolean;
}

export function useImportStudentsExcel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      sectionId,
      file,
      dryRun = true,
    }: {
      sectionId: string;
      file: File;
      dryRun?: boolean;
    }) => {
      const response = await apiClient.upload<ImportStudentsResponse>(
        `/class-sections/${sectionId}/import-students-excel?dryRun=${dryRun}`,
        { file },
      );
      return response.data;
    },
    onSuccess: (_, variables) => {
      if (!variables.dryRun) {
        queryClient.invalidateQueries({ queryKey: ['class-students', variables.sectionId] });
        queryClient.invalidateQueries({ queryKey: ['class-section', variables.sectionId] });
        queryClient.invalidateQueries({ queryKey: ['class-sections'] });
        queryClient.invalidateQueries({ queryKey: ['lecturer-students'] });
      }
    },
  });
}

export async function downloadImportTemplate() {
  const response = await apiClient.get<Blob>('/class-sections/import-template', {
    responseType: 'blob',
  });
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'eiu_danh_sach_sinh_vien_mau.xlsx');
  document.body.appendChild(link);
  link.click();
  link.parentNode?.removeChild(link);
  window.URL.revokeObjectURL(url);
}

