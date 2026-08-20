import { useState, useCallback } from 'react';
import type { AttendanceStatus } from '../_types';
import { useBatchOverrideAttendance } from '@/lib/api/hooks/attendance';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';

/**
 * Hook quản lý trạng thái điểm danh cho admin.
 * Lưu trữ local pending changes, và gửi batch override lên server khi bấm lưu.
 * Hoặc override từng sinh viên ngay khi bấm nút.
 */
export function useAttendanceOverride(sessionId: string | null) {
  const t = useTranslations('Admin.AttendanceTable');
  const [pendingChanges, setPendingChanges] = useState<Record<string, AttendanceStatus>>({});
  const batchOverride = useBatchOverrideAttendance();

  const handleStatusChange = useCallback(
    async (studentId: string, status: AttendanceStatus, currentStatus: AttendanceStatus) => {
      if (!sessionId || status === currentStatus) return;

      // Optimistic: update local state immediately
      setPendingChanges((prev) => ({ ...prev, [studentId]: status }));

      try {
        await batchOverride.mutateAsync({
          sessionId,
          records: [{ studentId, status: status as 'present' | 'late' | 'absent' | 'excused', reason: 'Admin manual override' }],
        });
      } catch (err: any) {
        // Revert on failure
        setPendingChanges((prev) => {
          const next = { ...prev };
          delete next[studentId];
          return next;
        });
        toast.error(
          err.response?.data?.error?.message ||
          err.response?.data?.message ||
          err.message ||
          t('overrideError')
        );
      }
    },
    [sessionId, batchOverride, t],
  );

  const resetChanges = useCallback(() => {
    setPendingChanges({});
  }, []);

  return { pendingChanges, handleStatusChange, resetChanges, isOverriding: batchOverride.isPending };
}

export function useAttendance(students: any[]) {
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>(() => {
    const initial: Record<string, AttendanceStatus> = {};
    if (students) {
      students.forEach((s) => {
        initial[s.enrollmentId] = s.status;
      });
    }
    return initial;
  });

  const handleStatusChange = (enrollmentId: string, status: AttendanceStatus) => {
    setAttendance((prev) => ({ ...prev, [enrollmentId]: status }));
  };

  return { attendance, handleStatusChange };
}
