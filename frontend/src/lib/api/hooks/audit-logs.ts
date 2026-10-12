import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api-client';

export type ActivityCategory =
  | 'attendance'
  | 'login'
  | 'face'
  | 'enrollment'
  | 'system';

export type ActivityMethod = 'SELF_CHECKIN' | 'MANUAL' | 'SYSTEM';

export interface AuditLogActor {
  userId: string;
  username: string;
  fullName: string;
  email: string;
  role: 'admin' | 'lecturer' | 'student';
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  actor: AuditLogActor;
  category: ActivityCategory;
  actionType: string;
  actionLabel: string;
  detail: string;
  method: ActivityMethod;
  deviceInfo: string;
  ipAddress: string;
  status: 'success' | 'failed';
  failureReason: string | null;
  sessionId: string | null;
  subjectCode: string | null;
  roomName: string | null;
  confidence: number | null;
  metadata: Record<string, unknown>;
}

export interface AuditLogsSummary {
  total: number;
  attendanceCount: number;
  aiCheckInCount: number;
  manualCount: number;
  failedCount: number;
  byRole: {
    admin: number;
    lecturer: number;
    student: number;
  };
}

export interface PaginatedAuditLogsResponse {
  data: AuditLogItem[];
  summary: AuditLogsSummary;
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface AuditLogsQueryParams {
  page?: number;
  limit?: number;
  actorId?: string;
  role?: 'all' | 'admin' | 'lecturer' | 'student';
  category?: 'all' | ActivityCategory;
  method?: 'all' | ActivityMethod;
  status?: 'all' | 'success' | 'failed';
  search?: string;
  from?: string;
  to?: string;
}

export function useAuditLogs(params: AuditLogsQueryParams = {}, enabled = true) {
  return useQuery<PaginatedAuditLogsResponse>({
    queryKey: ['audit-logs', params],
    queryFn: async () => {
      const cleanParams: Record<string, unknown> = {};
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '' && v !== 'all') {
          cleanParams[k] = v;
        }
      });
      const res = await apiClient.get<PaginatedAuditLogsResponse>('/audit-logs', {
        params: cleanParams,
      });
      return res.data;
    },
    enabled,
  });
}
