"use client";
import { useState, useEffect, useMemo } from 'react';
import clsx from 'clsx';
import {
  PiUsers,
  PiMagnifyingGlass,
  PiBroadcast,
  PiClockCountdown,
  PiChecksBold,
  PiCheckCircleBold,
} from 'react-icons/pi';
import type {
  SessionInfo,
  StudentAttendanceRecord,
  SessionAttendanceDetailResponse,
} from '@/lib/api/hooks/attendance';
import { useTranslations } from 'next-intl';
import ImageViewer from '@/components/ImageViewer';
import { createEventSource } from '@/lib/realtime/event-source';
import { useQueryClient } from '@tanstack/react-query';
import FaceReviewQueueModal, { type FaceReviewItem } from './FaceReviewQueueModal';
import AttendanceMethodBadges from '@/components/attendance/AttendanceMethodBadges';
import {
  filterActiveFaceReviewQueue,
  isPendingFaceReviewRecord,
  sortStudentsWithPendingReviewFirst,
} from '@/components/attendance/attendanceBadges';
import { apiClient } from '@/lib/api-client';
import toast from 'react-hot-toast';

interface Props {
  sessionId: string;
  students: StudentAttendanceRecord[];
  sessionValidations?: SessionInfo['validations'];
  onStatusChange: (studentId: string, status: 'present' | 'late' | 'absent' | 'excused') => void;
  onBatchStatusChange?: (studentIds: string[], status: 'present' | 'late' | 'absent' | 'excused') => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  totalStudents: number;
}

const STATUS_OPTIONS: {
  value: 'present' | 'late' | 'absent' | 'excused';
  color: string;
  glowColor: string;
}[] = [
  { value: 'present', color: '#10b981', glowColor: 'rgba(16, 185, 129, 0.35)' },
  { value: 'late', color: '#f59e0b', glowColor: 'rgba(245, 158, 11, 0.35)' },
  { value: 'absent', color: '#ef4444', glowColor: 'rgba(239, 68, 68, 0.35)' },
  { value: 'excused', color: '#3b82f6', glowColor: 'rgba(59, 130, 246, 0.35)' },
];

export default function AttendanceTable({
  sessionId,
  students,
  sessionValidations,
  onStatusChange,
  onBatchStatusChange,
  searchQuery,
  onSearchChange,
  totalStudents,
}: Props) {
  const t = useTranslations('Admin.AttendanceTable');
  const tDetail = useTranslations('Lecturer.ClassDetailPage');
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'idle'>('idle');
  const [recentlyUpdatedIds, setRecentlyUpdatedIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [faceReviewQueue, setFaceReviewQueue] = useState<FaceReviewItem[]>([]);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewModalIndex, setReviewModalIndex] = useState(0);
  const queryClient = useQueryClient();

  // Reset selectedIds when sessionId changes
  useEffect(() => {
    setSelectedIds([]);
  }, [sessionId]);

  // Fetch initial pending reviews on mount / when sessionId changes
  useEffect(() => {
    if (!sessionId) return;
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
      .catch((err) => {
        console.warn('[AttendanceTable] Failed to fetch pending face reviews:', err);
      });
  }, [sessionId]);

  // SSE Real-time Updates for check-ins
  useEffect(() => {
    if (!sessionId) return;

    const closeSse = createEventSource(`/attendance/sessions/${encodeURIComponent(sessionId)}/live`, {
      types: ['attendance-update', 'face-reregister-pending', 'ping'],
      onOpen: () => {
        setConnectionStatus('connected');
      },
      onClose: () => {
        setConnectionStatus('idle');
      },
      onEvent: (message) => {
        if (message.type === 'face-reregister-pending') {
          const pendingData = message.data as {
            attendanceId: string;
            sessionId: string;
            studentId: string;
            studentName: string;
            studentCode?: string;
            mssv?: string;
            note?: string;
            checkedInAt?: string;
            capturedAt?: string;
          };
          if (pendingData && pendingData.attendanceId) {
            const code = pendingData.studentCode || pendingData.mssv || '';
            const at = pendingData.checkedInAt || pendingData.capturedAt || new Date().toISOString();
            setFaceReviewQueue((prev) => {
              if (prev.some((item) => item.attendanceId === pendingData.attendanceId)) {
                return prev;
              }
              return [
                ...prev,
                {
                  attendanceId: pendingData.attendanceId,
                  studentId: pendingData.studentId,
                  studentName: pendingData.studentName,
                  studentCode: code,
                  mssv: code,
                  submittedAt: at,
                  capturedAt: at,
                  status: 'present',
                  hasOriginalFace: true,
                  hasCheckInPhoto: true,
                },
              ];
            });
            // Collect reviews quietly; only lecturer actions open the modal.
            queryClient.invalidateQueries({ queryKey: ['session-attendance', sessionId] });
          }
        }
        if (message.type === 'attendance-update') {
          const update = message.data as {
            studentId: string;
            fullName?: string;
            username?: string;
            status: 'present' | 'late' | 'absent' | 'excused';
            checkedInAt?: string;
            checkInMethod?: 'SELF_CHECKIN' | 'MANUAL';
            attendanceId?: string;
            note?: string;
          };

          if (update && update.studentId) {
            if (update.checkInMethod === 'MANUAL') {
              setFaceReviewQueue((prev) => {
                const nextQueue = prev.filter(
                  (item) =>
                    item.studentId !== update.studentId &&
                    (!update.attendanceId || item.attendanceId !== update.attendanceId)
                );
                if (nextQueue.length === 0) {
                  setIsReviewModalOpen(false);
                  setReviewModalIndex(0);
                }
                return nextQueue;
              });
            }

            setRecentlyUpdatedIds((prev) => [...prev, update.studentId]);
            setTimeout(() => {
              setRecentlyUpdatedIds((prev) => prev.filter((id) => id !== update.studentId));
            }, 3500);

            queryClient.setQueryData<SessionAttendanceDetailResponse>(
              ['session-attendance', sessionId],
              (old) => {
                if (!old) return old;
                const studentExists = old.students.some((s) => s.studentId === update.studentId);
                if (!studentExists) return old;

                const nextStudents = old.students.map((st) =>
                  st.studentId === update.studentId
                    ? {
                        ...st,
                        status: update.status,
                        checkedInAt: update.checkedInAt || new Date().toISOString(),
                        checkInMethod: update.checkInMethod || 'SELF_CHECKIN',
                        attendanceId: update.attendanceId || st.attendanceId,
                        note: update.note ?? st.note,
                      }
                    : st
                );

                return {
                  ...old,
                  summary: {
                    ...old.summary,
                    presentCount: nextStudents.filter((st) => st.status === 'present').length,
                    lateCount: nextStudents.filter((st) => st.status === 'late').length,
                    absentCount: nextStudents.filter((st) => st.status === 'absent').length,
                    excusedCount: nextStudents.filter((st) => st.status === 'excused').length,
                    pendingCount: nextStudents.filter((st) => st.status === 'pending').length,
                  },
                  students: nextStudents,
                };
              }
            );
          }

          queryClient.invalidateQueries({ queryKey: ['session-attendance', sessionId] });
        }
      },
    });

    return () => {
      closeSse();
      setConnectionStatus('idle');
    };
  }, [sessionId, queryClient]);

  const activeFaceReviewQueue = useMemo(
    () => filterActiveFaceReviewQueue(faceReviewQueue, students),
    [faceReviewQueue, students]
  );

  const counts = useMemo(() => {
    const c = { all: students.length, present: 0, late: 0, absent: 0, excused: 0, pending: 0 };
    for (const s of students) {
      if (s.status in c) {
        c[s.status as keyof typeof c]++;
      }
    }
    return c;
  }, [students]);

  const filteredStudents = sortStudentsWithPendingReviewFirst(
    students.filter((student) => {
      if (statusFilter !== 'all' && student.status !== statusFilter) return false;
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        student.mssv.toLowerCase().includes(q) ||
        student.name.toLowerCase().includes(q) ||
        student.email.toLowerCase().includes(q)
      );
    })
  );

  const filteredStudentIds = useMemo(() => filteredStudents.map((s) => s.studentId), [filteredStudents]);

  const isAllSelected = filteredStudentIds.length > 0 && filteredStudentIds.every((id) => selectedIds.includes(id));
  const isSomeSelected = selectedIds.length > 0 && !isAllSelected;

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredStudentIds);
    }
  };

  const toggleSelectOne = (studentId: string) => {
    setSelectedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleBatchStatus = (status: 'present' | 'late' | 'absent' | 'excused') => {
    if (selectedIds.length === 0) return;
    if (onBatchStatusChange) {
      onBatchStatusChange(selectedIds, status);
    } else {
      selectedIds.forEach((id) => onStatusChange(id, status));
    }
    setSelectedIds([]);
  };

  const handleMarkAll = (status: 'present' | 'late' | 'absent' | 'excused') => {
    if (filteredStudentIds.length === 0) return;
    if (onBatchStatusChange) {
      onBatchStatusChange(filteredStudentIds, status);
    } else {
      filteredStudentIds.forEach((id) => onStatusChange(id, status));
    }
    setSelectedIds([]);
  };

  const handleApproveFaceReview = async (attendanceId: string) => {
    try {
      const res = await apiClient.post<{ newStatus?: 'present' | 'late'; studentId?: string }>(
        `/attendance/sessions/${encodeURIComponent(sessionId)}/face-reviews/${encodeURIComponent(attendanceId)}/approve`
      );
      const nextStatus: 'present' | 'late' = res.data?.newStatus || 'present';
      toast.success(t('faceReviewApproveSuccess'));
      setFaceReviewQueue((prev) => {
        const nextQueue = prev.filter((item) => item.attendanceId !== attendanceId);
        const nextActive = filterActiveFaceReviewQueue(nextQueue, students);
        if (nextActive.length === 0) {
          setIsReviewModalOpen(false);
          setReviewModalIndex(0);
        } else if (reviewModalIndex >= nextActive.length) {
          setReviewModalIndex(Math.max(0, nextActive.length - 1));
        }
        return nextQueue;
      });
      queryClient.setQueryData<SessionAttendanceDetailResponse>(
        ['session-attendance', sessionId],
        (oldData) => {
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
        }
      );
      queryClient.invalidateQueries({ queryKey: ['session-attendance', sessionId] });
    } catch (err: unknown) {
      console.error('[AttendanceTable] Error approving face review:', err);
      toast.error(t('faceReviewApproveError'));
    }
  };

  const handleRejectFaceReview = async (attendanceId: string) => {
    try {
      await apiClient.post(
        `/attendance/sessions/${encodeURIComponent(sessionId)}/face-reviews/${encodeURIComponent(attendanceId)}/reject`
      );
      toast.error(t('faceReviewRejectSuccess'));
      setFaceReviewQueue((prev) => {
        const nextQueue = prev.filter((item) => item.attendanceId !== attendanceId);
        const nextActive = filterActiveFaceReviewQueue(nextQueue, students);
        if (nextActive.length === 0) {
          setIsReviewModalOpen(false);
          setReviewModalIndex(0);
        } else if (reviewModalIndex >= nextActive.length) {
          setReviewModalIndex(Math.max(0, nextActive.length - 1));
        }
        return nextQueue;
      });
      queryClient.setQueryData<SessionAttendanceDetailResponse>(
        ['session-attendance', sessionId],
        (oldData) => {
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
        }
      );
      queryClient.invalidateQueries({ queryKey: ['session-attendance', sessionId] });
    } catch (err: unknown) {
      console.error('[AttendanceTable] Error rejecting face review:', err);
      toast.error(t('faceReviewRejectError'));
    }
  };

  const handleOpenFaceReviewForStudent = (student: StudentAttendanceRecord) => {
    if (student.checkInMethod === 'MANUAL') return;
    const idx = activeFaceReviewQueue.findIndex(
      (item) => item.attendanceId === student.attendanceId || item.studentId === student.studentId
    );
    if (idx !== -1) {
      setReviewModalIndex(idx);
    } else if (student.attendanceId) {
      setFaceReviewQueue((prev) => [
        ...prev,
        {
          attendanceId: student.attendanceId!,
          studentId: student.studentId,
          studentName: student.name,
          studentCode: student.mssv,
          submittedAt: student.checkedInAt || new Date().toISOString(),
          status: student.status,
          hasOriginalFace: true,
          hasCheckInPhoto: true,
        },
      ]);
      setReviewModalIndex(activeFaceReviewQueue.length);
    }
    setIsReviewModalOpen(true);
  };

  const filterTabs = [
    { key: 'all', label: tDetail('filterAll'), count: counts.all, dot: '' },
    { key: 'present', label: t('present'), count: counts.present, dot: 'bg-emerald-500' },
    { key: 'late', label: t('late'), count: counts.late, dot: 'bg-amber-500' },
    { key: 'absent', label: t('absent'), count: counts.absent, dot: 'bg-red-500' },
    { key: 'excused', label: t('excused'), count: counts.excused, dot: 'bg-blue-500' },
    ...(counts.pending > 0
      ? [{ key: 'pending', label: tDetail('pending'), count: counts.pending, dot: 'bg-slate-400' }]
      : []),
  ];

  return (
    <>
      <div className="bg-surface-card rounded-2xl border border-surface-border shadow-sm trans-color overflow-hidden flex-1 flex flex-col min-h-0">
        {/* Table Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-surface-border shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
              <PiUsers size={16} className="text-amber-600 dark:text-amber-400" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-heading text-sm font-extrabold text-text-primary">
                {tDetail('roster')}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 leading-none">
                {filteredStudents.length}/{totalStudents}
              </span>

              {/* Quick Select All & Mark All Present Buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className={clsx(
                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer',
                    isAllSelected
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-surface-bg hover:bg-surface-card border-surface-border text-text-secondary hover:text-text-primary'
                  )}
                  title={isAllSelected ? (t('deselectAll') || 'Bỏ chọn') : (t('selectAll') || 'Chọn tất cả')}
                >
                  <PiChecksBold size={12} />
                  <span>{isAllSelected ? (t('deselectAll') || 'Bỏ chọn') : (t('selectAll') || 'Chọn tất cả')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleMarkAll('present')}
                  title={t('markAllPresentHint')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                >
                  <PiCheckCircleBold size={12} />
                  <span>{t('markAllPresent') || 'Tất cả có mặt'}</span>
                </button>

                {/* Nút mở hàng đợi duyệt ảnh khuôn mặt */}
                {activeFaceReviewQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewModalIndex(0);
                      setIsReviewModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950 dark:hover:bg-amber-900 dark:text-amber-100 border border-amber-200 dark:border-amber-700 transition-colors cursor-pointer"
                  >
                    <PiClockCountdown size={13} />
                    <span>{t('reviewNewPhotosBtn', { count: activeFaceReviewQueue.length })}</span>
                  </button>
                )}
              </div>

              {/* Realtime Live Pulse Indicator */}
              {connectionStatus === 'connected' && (
                <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold leading-none">
                  <PiBroadcast className="animate-pulse text-emerald-500" size={13} />
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                  </span>
                  <span>{tDetail('liveUpdates')}</span>
                </div>
              )}
              {connectionStatus === 'connecting' && (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 text-[10px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>{tDetail('connecting')}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Status Filter Pills with Live Counts */}
            <div className="flex items-center bg-surface-bg p-0.5 rounded-xl border border-surface-border gap-0.5 flex-wrap">
              {filterTabs.map((tab) => {
                const isActive = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={clsx(
                      'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap',
                      isActive
                        ? 'bg-amber-500 text-white shadow-2xs'
                        : 'text-text-muted hover:text-text-primary'
                    )}
                  >
                    {tab.dot && !isActive && (
                      <span className={clsx('w-1.5 h-1.5 rounded-full', tab.dot)} />
                    )}
                    <span>{tab.label}</span>
                    <span
                      className={clsx(
                        'px-1.2 py-0.2 rounded text-[10px] font-extrabold',
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-card text-text-secondary'
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="flex items-center bg-surface-bg rounded-xl px-2.5 py-1 border border-surface-border trans-all focus-within:border-amber-400 focus-within:shadow-[0_0_0_3px_rgba(245,158,11,0.1)]">
              <PiMagnifyingGlass className="text-text-muted mr-1.5 shrink-0" size={14} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t('searchPlaceholder') || 'Search...'}
                className="bg-transparent border-none outline-none text-xs text-text-primary w-36 sm:w-44 placeholder:text-text-muted"
              />
            </div>
          </div>
        </div>

        {/* Batch Action Toolbar when students are selected */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 bg-emerald-500/10 dark:bg-emerald-500/15 border-b border-emerald-500/30 text-xs animate-slide-up shrink-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-emerald-700 dark:text-emerald-400 text-xs">
                {t('selectedCount', { count: selectedIds.length }) || `Đã chọn ${selectedIds.length} sinh viên`}
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-[11px] font-semibold text-text-muted hover:text-text-primary underline cursor-pointer"
              >
                {t('deselectAll') || 'Bỏ chọn'}
              </button>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-text-muted font-bold mr-1 hidden sm:inline">
                {t('markSelectedAs') || 'Đánh dấu thành:'}
              </span>
              <button
                type="button"
                onClick={() => handleBatchStatus('present')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-95 shadow-sm transition-all flex items-center gap-1 cursor-pointer"
              >
                <span>✓</span> {t('present')}
              </button>
              <button
                type="button"
                onClick={() => handleBatchStatus('late')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white bg-amber-500 hover:bg-amber-600 active:scale-95 shadow-sm transition-all flex items-center gap-1 cursor-pointer"
              >
                <span>!</span> {t('late')}
              </button>
              <button
                type="button"
                onClick={() => handleBatchStatus('absent')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white bg-rose-600 hover:bg-rose-700 active:scale-95 shadow-sm transition-all flex items-center gap-1 cursor-pointer"
              >
                <span>✕</span> {t('absent')}
              </button>
              <button
                type="button"
                onClick={() => handleBatchStatus('excused')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-sm transition-all flex items-center gap-1 cursor-pointer"
              >
                <span>ℹ</span> {t('excused')}
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Table */}
        <div className="overflow-auto custom-scrollbar flex-1 relative">
          <table className="w-full relative min-w-[760px]">
            <thead className="sticky top-0 z-10 bg-surface-input shadow-[0_1px_3px_rgba(0,0,0,0.05)] backdrop-blur-sm">
              <tr className="border-b border-surface-border">
                <th className="text-center px-2 py-2 text-[10px] uppercase tracking-wider font-bold text-text-muted w-14">
                  <div className="flex items-center justify-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeSelected;
                      }}
                      onChange={toggleSelectAll}
                      title={isAllSelected ? (t('deselectAll') || 'Bỏ chọn') : (t('selectAll') || 'Chọn tất cả')}
                      className="w-4 h-4 rounded border-surface-border text-emerald-600 accent-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <span>#</span>
                  </div>
                </th>
                <th className="text-left px-3.5 py-2 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                  {t('mssv') || 'MSSV'}
                </th>
                <th className="text-left px-3.5 py-2 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                  {t('student') || 'Student'}
                </th>
                <th className="text-left px-3.5 py-2 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                  {t('time') || 'Time'}
                </th>
                <th className="text-left px-3.5 py-2 text-[10px] uppercase tracking-wider font-bold text-text-muted">
                  {t('method') || 'Method'}
                </th>
                <th className="text-center px-3.5 py-2 text-[10px] uppercase tracking-wider font-bold text-text-muted min-w-[280px]">
                  {t('attendance') || 'Attendance'}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((student, idx) => {
                const currentStatus = student.status;
                const isRecentlyUpdated = recentlyUpdatedIds.includes(student.studentId);
                const isSelected = selectedIds.includes(student.studentId);

                return (
                  <tr
                    key={student.studentId}
                    className={clsx(
                      'trans-color transition-all duration-300',
                      isRecentlyUpdated
                        ? 'bg-emerald-100/70 dark:bg-emerald-500/20 ring-2 ring-emerald-500/80 shadow-md'
                        : isSelected
                        ? 'bg-emerald-500/10 dark:bg-emerald-500/15 ring-1 ring-emerald-500/30'
                        : idx % 2 === 1
                        ? 'bg-surface-input/30 hover:bg-amber-50/40 dark:hover:bg-amber-500/5'
                        : 'hover:bg-amber-50/40 dark:hover:bg-amber-500/5',
                      idx < filteredStudents.length - 1 && 'border-b border-surface-border/40'
                    )}
                  >
                    <td className="text-center px-2 py-1.5">
                      <div className="flex items-center justify-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(student.studentId)}
                          className="w-4 h-4 rounded border-surface-border text-emerald-600 accent-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-text-muted/60">{idx + 1}</span>
                      </div>
                    </td>
                    <td className="px-3.5 py-1.5">
                      <span className="text-xs font-mono font-bold text-text-secondary">
                        {student.mssv}
                      </span>
                    </td>
                    <td className="px-3.5 py-1.5">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-extrabold flex-shrink-0 shadow-2xs"
                          style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
                        >
                          {student.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-text-primary leading-tight flex items-center gap-1.5">
                            <span className="truncate">{student.name}</span>
                            {isRecentlyUpdated && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-emerald-500 text-white animate-pulse">
                                {tDetail('justCheckedIn')}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] font-medium text-text-muted truncate max-w-[220px] leading-tight">
                            {student.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-1.5">
                      <span className="text-xs font-mono font-bold text-text-secondary">
                        {student.checkedInAt
                          ? new Date(student.checkedInAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </span>
                    </td>
                    <td className="px-3.5 py-1.5">
                      <AttendanceMethodBadges
                        compareMismatch
                        record={student}
                        sessionValidations={sessionValidations}
                        compact
                        selfCheckinTone="amber"
                        onPhotoClick={setSelectedPhoto}
                        photoButtonLabel={tDetail('photo')}
                        onFaceReviewClick={handleOpenFaceReviewForStudent}
                      />
                    </td>
                    <td className="px-3.5 py-1.5">
                      <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                        {isPendingFaceReviewRecord(student) ? (
                          <button
                            type="button"
                            onClick={() => handleOpenFaceReviewForStudent(student)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950 dark:hover:bg-amber-900 dark:text-amber-100 border border-amber-200 dark:border-amber-700 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 whitespace-nowrap"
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
                                onClick={() => onStatusChange(student.studentId, opt.value)}
                                className={clsx(
                                  'px-2.5 py-1 rounded-lg text-[11px] font-extrabold trans-all cursor-pointer border whitespace-nowrap',
                                  isActive
                                    ? 'text-white scale-105'
                                    : 'bg-surface-input text-text-muted border-surface-border hover:scale-105 hover:bg-surface-card-hover'
                                )}
                                style={
                                  isActive
                                    ? {
                                        background: opt.color,
                                        borderColor: opt.color,
                                        boxShadow: `0 0 10px ${opt.glowColor}`,
                                      }
                                    : undefined
                                }
                              >
                                {t(opt.value)}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredStudents.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-text-muted text-sm">
                    {t('noStudentsFound')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {selectedPhoto && (
        <ImageViewer attendanceId={selectedPhoto} onClose={() => setSelectedPhoto(null)} />
      )}
      {isReviewModalOpen && activeFaceReviewQueue.length > 0 && (
        <FaceReviewQueueModal
          queue={activeFaceReviewQueue}
          currentIndex={Math.min(reviewModalIndex, activeFaceReviewQueue.length - 1)}
          onClose={() => setIsReviewModalOpen(false)}
          onApprove={handleApproveFaceReview}
          onReject={handleRejectFaceReview}
          onNavigate={(idx) => setReviewModalIndex(idx)}
        />
      )}
    </>
  );
}
