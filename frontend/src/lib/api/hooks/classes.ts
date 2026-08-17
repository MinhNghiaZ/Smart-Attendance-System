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

export function useClasses(page = 1, limit = 10, filters?: { semesterId?: string, lecturerId?: string }) {
  return useQuery({
    queryKey: ['class-sections', { page, limit, ...filters }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (filters?.semesterId) params.append('semesterId', filters.semesterId);
      if (filters?.lecturerId) params.append('lecturerId', filters.lecturerId);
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
