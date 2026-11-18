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
export interface SessionInfo {
  sessionId: string;
  sectionId: string;
  subjectName: string;
  subjectCode: string;
  room: string;
  date: string;
  startTime: string;
  endTime: string;
  sessionStatus: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  validations: {
    networkValidationEnabled: boolean;
    gpsValidationEnabled: boolean;
    faceValidationEnabled: boolean;
  };
  timeWindows?: {
    earlyBufferMinutes: number;
    gracePeriodMinutes: number;
    maxLateMinutes: number;
  };
}

export interface AttendanceSummary {
  totalStudents: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  pendingCount: number;
}

export type VerificationLayerOutcome =
  | 'passed'
  | 'warning'
  | 'failed'
  | 'pending_review'
  | 'skipped';

export type FaceVerificationStatus =
  | 'matched'
  | 'auto_registered'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'failed'
  | 'skipped';

export interface VerificationSummary {
  passedSteps: number;
  totalSteps: number;
  layers: {
    network: VerificationLayerOutcome;
    gps: VerificationLayerOutcome;
    face: VerificationLayerOutcome;
  };
  faceStatus: FaceVerificationStatus;
  faceSimilarity: number | null;
  gpsReason: string | null;
  gpsDistanceMetres?: number | null;
  failureReason: string | null;
}

export interface StudentAttendanceRecord {
  enrollmentId: string;
  studentId: string;
  mssv: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  faceRegistered: boolean;
  attendanceId: string | null;
  status: 'present' | 'late' | 'absent' | 'excused' | 'pending';
  checkInMethod: 'SELF_CHECKIN' | 'MANUAL' | null;
  checkedInAt: string | null;
  note: string | null;
  confidence: number | null;
  hasPhoto?: boolean;
  recognitionResult?: string | null;
  verificationSummary?: VerificationSummary | null;
  deviceInfo: string | null;
  ipAddress: string | null;
  isOverridden: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface SessionAttendanceDetailResponse {
  session: SessionInfo;
  summary: AttendanceSummary;
  students: StudentAttendanceRecord[];
}

export interface BatchOverrideItem {
  studentId: string;
  status: 'present' | 'late' | 'absent' | 'excused';
  reason: string;
}

export interface SessionControlsResponse {
  sessionId: string;
  networkValidationEnabled: boolean;
  gpsValidationEnabled: boolean;
  faceValidationEnabled: boolean;
  earlyBufferMinutes?: number | null;
  gracePeriodMinutes?: number | null;
  maxLateMinutes?: number | null;
  sessionStatus: string;
  updatedAt: string;
}

// ----------------------------------------------------------------------
// NEW HOOKS
// ----------------------------------------------------------------------

export function useSessionAttendance(sessionId: string | null) {
  return useQuery({
    queryKey: ['session-attendance', sessionId],
    queryFn: async () => {
      const response = await apiClient.get<SessionAttendanceDetailResponse>(`/attendance/sessions/${sessionId}`);
      return response.data;
    },
    enabled: !!sessionId,
    // Scheduled finalization does not originate from a student BullMQ/SSE event.
    // Refresh unresolved rosters while this screen is visible.
    refetchInterval: (query) =>
      query.state.data?.students.some((student) => student.status === 'pending')
        ? 60_000
        : false,
  });
}

export function useBatchOverrideAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sessionId, records }: { sessionId: string; records: BatchOverrideItem[] }) => {
      const response = await apiClient.patch<{ overridden: number; failed: string[] }>(
        `/attendance/sessions/${sessionId}/records`,
        { records }
      );
      return response.data;
    },
    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['session-attendance', variables.sessionId] }),
        queryClient.invalidateQueries({ queryKey: ['class-sessions'] }),
      ]);
    },
  });
}

export function useUpdateSessionControls() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sessionId, data }: { sessionId: string; data: Partial<SessionControlsResponse> }) => {
      const response = await apiClient.patch<SessionControlsResponse>(
        `/attendance/sessions/${sessionId}/controls`,
        data
      );
      return response.data;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['session-attendance', variables.sessionId] });
    },
  });
}
