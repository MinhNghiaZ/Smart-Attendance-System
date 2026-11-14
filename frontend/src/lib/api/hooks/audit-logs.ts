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

export const KNOWN_AUDIT_ACTION_TYPES = new Set([
  'LOGIN_SUCCESS',
  'LOGIN_GOOGLE_SUCCESS',
  'LOGIN_2FA_VERIFIED',
  'LOGIN_FAILED',
  'LOGIN_ACCOUNT_LOCKED',
  'LOGIN_ROLE_RESTRICTED',
  'LOGIN_GOOGLE_NOT_REGISTERED',
  'LOGIN_GOOGLE_INVALID_TOKEN',
  'LOGIN_2FA_RESENT',
  'LOGOUT',
  'TOKEN_REFRESHED',
  'TOKEN_REFRESH_FAILED',
  'PASSWORD_CHANGED',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'PASSWORD_RESET_FAILED',
  'TWO_FACTOR_TOGGLED',
  'CHECK_IN',
  'FACE_CHECKIN_SUCCESS',
  'FACE_CHECKIN_FAILED',
  'CHECKIN_SUBMISSION_REJECTED',
  'MANUAL_STATUS_OVERRIDE',
  'MANUAL_MARK_PRESENT',
  'MANUAL_MARK_ABSENT',
  'SESSION_OPENED',
  'SESSION_CLOSED',
  'SESSION_AUTO_CLOSED',
  'DISPUTE_SUBMITTED',
  'DISPUTE_APPROVED',
  'DISPUTE_REJECTED',
  'FACE_REGISTERED',
  'FACE_UPDATED',
  'FACE_RE_REGISTERED',
  'FACE_REGISTRATION_FAILED',
  'STUDENT_ENROLLED',
  'STUDENT_UNENROLLED',
  'STUDENTS_IMPORTED',
  'CLASS_SECTION_CREATED',
  'CLASS_SECTION_UPDATED',
  'CLASS_SECTION_DELETED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_LOCKED',
  'USER_UNLOCKED',
  'USER_DELETED',
  'SETTINGS_UPDATED',
  'SUBNET_CREATED',
  'SUBNET_UPDATED',
  'SUBNET_DELETED',
  'SYSTEM_EVENT',
]);

export function getTranslatedAuditActionLabel(
  item: Pick<AuditLogItem, 'actionType' | 'actionLabel'>,
  t: (key: string) => string,
): string {
  if (KNOWN_AUDIT_ACTION_TYPES.has(item.actionType)) {
    const key = `actionTypes.${item.actionType}`;
    const translated = t(key);
    if (translated && translated !== key && !translated.endsWith(key)) {
      return translated;
    }
  }
  return item.actionLabel;
}

