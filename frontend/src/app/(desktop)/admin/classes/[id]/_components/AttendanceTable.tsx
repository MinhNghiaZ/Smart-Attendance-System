'use client';

import { useState, useEffect, useMemo } from 'react';
import clsx from 'clsx';
import {
  PiUsers,
  PiMagnifyingGlass,
  PiTrash,
  PiClockCountdown,
} from 'react-icons/pi';
import type { AttendanceStatus } from '../_types';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { useUnenrollStudent } from '@/lib/api/hooks/classes';
import type {
  SessionInfo,
  StudentAttendanceRecord,
  SessionAttendanceDetailResponse,
} from '@/lib/api/hooks/attendance';
import ConfirmModal from '@/app/(desktop)/admin/_components/ConfirmModal';
import ImageViewer from '@/components/ImageViewer';
import FaceReviewQueueModal, {
  type FaceReviewItem,
} from '@/app/(desktop)/lecturer/classes/[id]/_components/FaceReviewQueueModal';
import AttendanceMethodBadges from '@/components/attendance/AttendanceMethodBadges';
import {
  filterActiveFaceReviewQueue,
  isPendingFaceReviewRecord,
  sortStudentsWithPendingReviewFirst,
} from '@/components/attendance/attendanceBadges';
import { apiClient } from '@/lib/api-client';
import toast from 'react-hot-toast';

interface Props {
  sessionId?: string;
  /** Real attendance records from GET /attendance/sessions/:sessionId */
  records: StudentAttendanceRecord[];
  /** Session validation toggles from GET /attendance/sessions/:sessionId */
  sessionValidations?: SessionInfo['validations'];
  /** Pending local overrides (studentId → new status) */
  pendingChanges: Record<string, AttendanceStatus>;
  /** Callback when admin clicks a status button */
  onStatusChange: (studentId: string, status: AttendanceStatus, currentStatus: AttendanceStatus) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  totalStudents: number;
  sectionId?: string;
  isLoading?: boolean;
}

const STATUS_OPTIONS: { value: AttendanceStatus; labelKey: string; color: string; glowColor: string }[] = [
  { value: 'present', labelKey: 'present', color: '#10b981', glowColor: 'rgba(16, 185, 129, 0.4)' },
  { value: 'late', labelKey: 'late', color: '#f59e0b', glowColor: 'rgba(245, 158, 11, 0.4)' },
  { value: 'absent', labelKey: 'absent', color: '#ef4444', glowColor: 'rgba(239, 68, 68, 0.4)' },
  { value: 'excused', labelKey: 'excused', color: '#3b82f6', glowColor: 'rgba(59, 130, 246, 0.4)' },
];

export default function AttendanceTable({
  sessionId,
  records,
  sessionValidations,
  pendingChanges,
  onStatusChange,
  searchQuery,
  onSearchChange,
  totalStudents,
  sectionId,
  isLoading,
}: Props) {
  const t = useTranslations('Admin.AttendanceTable');
  const queryClient = useQueryClient();
  const [unenrollTarget, setUnenrollTarget] = useState<StudentAttendanceRecord | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [faceReviewQueue, setFaceReviewQueue] = useState<FaceReviewItem[]>([]);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewModalIndex, setReviewModalIndex] = useState(0);

  const unenrollMutation = useUnenrollStudent();

  useEffect(() => {
    if (!sessionId) {
      setFaceReviewQueue([]);
      return;
    }
    apiClient
      .get<FaceReviewItem[]>(`/attendance/sessions/${encodeURIComponent(sessionId)}/pending-face-reviews`)
      .then((res) => {
        if (res.data && res.data.length > 0) {
          const normalized = res.data.map((item) => {
            const code = item.studentCode || item.mssv || '';
            const at = item.submittedAt || item.capturedAt || new Date().toISOString();
            return {
              ...item,
              studentCode: code,
              mssv: code,
              submittedAt: at,
              capturedAt: at,
              hasOriginalFace: item.hasOriginalFace ?? true,
              hasCheckInPhoto: item.hasCheckInPhoto ?? true,
            };
          });
          setFaceReviewQueue(normalized);
        } else {
          setFaceReviewQueue([]);
        }
      })
      .catch(() => {
        setFaceReviewQueue([]);
      });
  }, [sessionId]);

  const activeFaceReviewQueue = useMemo(
    () => filterActiveFaceReviewQueue(faceReviewQueue, records),
    [faceReviewQueue, records]
  );

  const filteredRecords = sortStudentsWithPendingReviewFirst(
    records.filter((rec) => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        rec.mssv.toLowerCase().includes(q) ||
        rec.name.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q)
      );
    })
  );

  const handleOpenFaceReviewForStudent = (student: StudentAttendanceRecord) => {
    if (student.checkInMethod === 'MANUAL') return;
    const idx = activeFaceReviewQueue.findIndex(
      (item) => item.attendanceId === student.attendanceId || item.studentId === student.studentId
    );
    if (idx !== -1) {
      setReviewModalIndex(idx);
    } else if (student.attendanceId) {
      const fallbackItem: FaceReviewItem = {
        attendanceId: student.attendanceId,
        studentId: student.studentId,
        studentName: student.name,
        studentCode: student.mssv,
        mssv: student.mssv,
        submittedAt: student.checkedInAt || new Date().toISOString(),
        capturedAt: student.checkedInAt || new Date().toISOString(),
        status: student.status,
        hasOriginalFace: true,
        hasCheckInPhoto: true,
      };
      setFaceReviewQueue((prev) => [...prev, fallbackItem]);
      setReviewModalIndex(activeFaceReviewQueue.length);
    }
    setIsReviewModalOpen(true);
  };

  const handleApproveFaceReview = async (attendanceId: string) => {
    if (!sessionId) return;
    try {
      const res = await apiClient.post<{ newStatus?: 'present' | 'late'; studentId?: string }>(
        `/attendance/sessions/${encodeURIComponent(sessionId)}/face-reviews/${encodeURIComponent(attendanceId)}/approve`
      );
      const nextStatus: 'present' | 'late' = res.data?.newStatus || 'present';
      toast.success(t('faceReviewApproveSuccess'));
      setFaceReviewQueue((prev) => {
        const nextQueue = prev.filter((item) => item.attendanceId !== attendanceId);
        const nextActive = filterActiveFaceReviewQueue(nextQueue, records);
        if (nextActive.length === 0) {
          setIsReviewModalOpen(false);
          setReviewModalIndex(0);
        } else if (reviewModalIndex >= nextActive.length) {
          setReviewModalIndex(Math.max(0, nextActive.length - 1));
        }
        return nextQueue;
      });
      const updateCachedSession = (
        oldData: SessionAttendanceDetailResponse | undefined
      ): SessionAttendanceDetailResponse | undefined => {
        if (!oldData) return oldData;
        return {
          ...oldData,
          students: oldData.students.map((s) => {
            if (s.attendanceId !== attendanceId) return s;
            const nextNote = s.note?.includes('PENDING_FACE_REVIEW')
              ? s.note.replace('PENDING_FACE_REVIEW', 'FACE_APPROVED')
              : s.note;
            const prevSummary = s.verificationSummary;
            return {
              ...s,
              status: nextStatus,
              note: nextNote,
              verificationSummary: prevSummary
                ? {
                    ...prevSummary,
                    faceStatus: 'approved' as const,
                    passedSteps: Math.min(prevSummary.totalSteps, prevSummary.passedSteps + 1),
                    layers: {
                      ...prevSummary.layers,
                      face: 'passed' as const,
                    },
                  }
                : prevSummary,
            };
          }),
        };
      };
      queryClient.setQueryData<SessionAttendanceDetailResponse>(
        ['session-attendance', sessionId],
        updateCachedSession
      );
      queryClient.setQueryData<SessionAttendanceDetailResponse>(
        ['admin', 'session-attendance', sessionId],
        updateCachedSession
      );
      queryClient.invalidateQueries({ queryKey: ['session-attendance', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'session-attendance', sessionId] });
    } catch (err: unknown) {
      console.error('[AdminAttendanceTable] Error approving face review:', err);
      toast.error(t('faceReviewApproveError'));
    }
  };

  const handleRejectFaceReview = async (attendanceId: string) => {
    if (!sessionId) return;
    try {
      await apiClient.post(
        `/attendance/sessions/${encodeURIComponent(sessionId)}/face-reviews/${encodeURIComponent(attendanceId)}/reject`
      );
      toast.error(t('faceReviewRejectSuccess'));
      setFaceReviewQueue((prev) => {
        const nextQueue = prev.filter((item) => item.attendanceId !== attendanceId);
        const nextActive = filterActiveFaceReviewQueue(nextQueue, records);
        if (nextActive.length === 0) {
          setIsReviewModalOpen(false);
          setReviewModalIndex(0);
        } else if (reviewModalIndex >= nextActive.length) {
          setReviewModalIndex(Math.max(0, nextActive.length - 1));
        }
        return nextQueue;
      });
      const updateCachedSession = (
        oldData: SessionAttendanceDetailResponse | undefined
      ): SessionAttendanceDetailResponse | undefined => {
        if (!oldData) return oldData;
        return {
          ...oldData,
          students: oldData.students.map((s) => {
            if (s.attendanceId !== attendanceId) return s;
            const nextNote = s.note?.includes('PENDING_FACE_REVIEW')
              ? s.note.replace('PENDING_FACE_REVIEW', 'FACE_REJECTED')
              : s.note;
            const prevSummary = s.verificationSummary;
            return {
              ...s,
              status: 'absent' as const,
              note: nextNote,
              verificationSummary: prevSummary
                ? {
                    ...prevSummary,
                    faceStatus: 'rejected' as const,
                    failureReason: 'FACE_REJECTED',
                    layers: {
                      ...prevSummary.layers,
                      face: 'failed' as const,
                    },
                  }
                : prevSummary,
            };
          }),
        };
      };
      queryClient.setQueryData<SessionAttendanceDetailResponse>(
        ['session-attendance', sessionId],
        updateCachedSession
      );
      queryClient.setQueryData<SessionAttendanceDetailResponse>(
        ['admin', 'session-attendance', sessionId],
        updateCachedSession
      );
      queryClient.invalidateQueries({ queryKey: ['session-attendance', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'session-attendance', sessionId] });
    } catch (err: unknown) {
      console.error('[AdminAttendanceTable] Error rejecting face review:', err);
      toast.error(t('faceReviewRejectError'));
    }
  };

  const formatTime = (iso: string | null) => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    } catch {
      return '—';
    }
  };

  const handleUnenroll = async () => {
    if (!unenrollTarget || !sectionId) return;

    try {
      await unenrollMutation.mutateAsync({
        sectionId,
        studentId: unenrollTarget.studentId,
      });
      toast.success(t('unenrollSuccess'));
      setUnenrollTarget(null);
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('unenrollError')
      );
    }
  };

  if (isLoading) {
    return (
      <div className="bg-surface-card rounded-2xl border-2 border-surface-border shadow-sm trans-color overflow-hidden flex-1 flex items-center justify-center min-h-[200px]">
        <span className="text-text-muted text-sm animate-pulse">{t('loading')}</span>
      </div>
    );
  }

  return (
    <div className="bg-surface-card rounded-2xl border-2 border-surface-border shadow-sm trans-color overflow-hidden flex-1 flex flex-col min-h-0">
      {/* Table Header Bar */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-surface-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center">
            <PiUsers size={20} className="text-emerald-600" />
          </div>
          <div className="flex items-center gap-2.5">
            <h3 className="font-heading text-[16px] font-extrabold text-text-primary">
              {t('studentAttendance')}
            </h3>
            <span className="px-2.5 py-1 rounded-full text-[12px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              {totalStudents} {t('students')}
            </span>
          </div>
        </div>
        <div className="flex items-center bg-surface-bg rounded-xl px-3 py-2 border border-surface-border trans-all focus-within:border-emerald-400 focus-within:shadow-[0_0_0_3px_rgba(16,185,129,0.1)]">
          <PiMagnifyingGlass className="text-text-muted mr-2 shrink-0" size={16} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="bg-transparent border-none outline-none text-[13px] text-text-primary w-48 placeholder:text-text-muted"
          />
        </div>
      </div>

      {/* Scrollable Table */}
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full relative">
          <thead className="sticky top-0 z-10 bg-surface-input shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <tr className="border-b border-surface-border">
              <th className="text-center px-3 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted w-12">#</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('mssv')}</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('student')}</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('time')}</th>
              <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('method')}</th>
              <th className="text-center px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('attendance')}</th>
              {sectionId && (
                <th className="text-right px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('actions')}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredRecords.map((rec, idx) => {
              // Use pending override status if exists, else API status
              const currentStatus = pendingChanges[rec.studentId] || rec.status;
              const displayName = rec.name && rec.name !== 'Unknown' ? rec.name : rec.mssv;
              const initials = displayName.substring(0, 2).toUpperCase();
              return (
                <tr key={rec.studentId} className={clsx(
                  "trans-color hover:bg-emerald-50/50 dark:hover:bg-emerald-500/5",
                  idx < filteredRecords.length - 1 && "border-b border-surface-border/40",
                  idx % 2 === 1 && "bg-surface-input/40"
                )}>
                  <td className="text-center px-3 py-4">
                    <span className="text-[12px] font-bold text-text-muted/60">{idx + 1}</span>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-[13px] font-mono font-bold text-text-muted">{rec.mssv}</span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-[14px] font-extrabold flex-shrink-0 shadow-md"
                           style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
                        {initials}
                      </div>
                      <div>
                        <p className="text-[14px] font-bold text-text-primary">{displayName}</p>
                        <p className="text-[12px] font-medium text-text-muted">{rec.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-[13px] font-bold text-text-secondary">
                      {formatTime(rec.checkedInAt)}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <AttendanceMethodBadges
                      record={rec}
                      sessionValidations={sessionValidations}
                      selfCheckinTone="teal"
                      onPhotoClick={setSelectedPhoto}
                      photoButtonLabel={t('photo')}
                      onFaceReviewClick={handleOpenFaceReviewForStudent}
                    />
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center justify-center gap-1.5">
                      {isPendingFaceReviewRecord(rec) ? (
                        <button
                          type="button"
                          onClick={() => handleOpenFaceReviewForStudent(rec)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-[11px] font-extrabold bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950 dark:hover:bg-amber-900 dark:text-amber-100 border border-amber-200 dark:border-amber-700 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 whitespace-nowrap"
                        >
                          <PiClockCountdown size={14} className="shrink-0" />
                          <span>{t('pendingFaceReviewBtn')}</span>
                        </button>
                      ) : (
                        STATUS_OPTIONS.map((opt) => {
                          const isActive = currentStatus === opt.value;
                          return (
                            <button
                              key={opt.value}
                              onClick={() => onStatusChange(rec.studentId, opt.value, currentStatus)}
                              className={clsx(
                                "px-3 py-1.5 rounded-[10px] text-[11px] font-extrabold trans-all cursor-pointer border",
                                isActive
                                  ? "text-white scale-105"
                                  : "bg-surface-input text-text-muted border-surface-border hover:scale-105"
                              )}
                              style={isActive ? {
                                background: opt.color,
                                borderColor: opt.color,
                                boxShadow: `0 0 12px ${opt.glowColor}`,
                              } : undefined}
                            >
                              {t(opt.labelKey)}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </td>
                  {sectionId && (
                    <td className="px-4 py-4 text-right">
                      <button
                        onClick={() => setUnenrollTarget(rec)}
                        className="p-2 rounded-xl text-text-muted hover:text-red-500 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 trans-all"
                        title={t('unenroll')}
                      >
                        <PiTrash size={16} />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {filteredRecords.length === 0 && (
              <tr>
                <td colSpan={sectionId ? 7 : 6} className="text-center py-12 text-text-muted text-[14px]">
                  {t('noStudentsFound')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        isOpen={unenrollTarget !== null}
        title={t('unenrollConfirmTitle')}
        message={t('unenrollConfirmMsg', {
          name: unenrollTarget?.name && unenrollTarget.name !== 'Unknown' ? unenrollTarget.name : (unenrollTarget?.mssv || ''),
          mssv: unenrollTarget?.mssv || '',
        })}
        type="delete"
        onConfirm={handleUnenroll}
        onCancel={() => setUnenrollTarget(null)}
      />

      {selectedPhoto && (
        <ImageViewer
          attendanceId={selectedPhoto}
          onClose={() => setSelectedPhoto(null)}
        />
      )}

      {isReviewModalOpen && activeFaceReviewQueue.length > 0 && (
        <FaceReviewQueueModal
          queue={activeFaceReviewQueue}
          currentIndex={Math.min(reviewModalIndex, activeFaceReviewQueue.length - 1)}
          onClose={() => setIsReviewModalOpen(false)}
          onNavigate={setReviewModalIndex}
          onApprove={handleApproveFaceReview}
          onReject={handleRejectFaceReview}
        />
      )}
    </div>
  );
}
