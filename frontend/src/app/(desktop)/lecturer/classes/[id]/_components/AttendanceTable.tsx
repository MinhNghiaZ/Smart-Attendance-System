"use client";
import { useState, useEffect } from 'react';
import clsx from 'clsx';
import { PiUsers, PiMagnifyingGlass, PiImageDuotone, PiBroadcast } from 'react-icons/pi';
import type { StudentAttendanceRecord, SessionAttendanceDetailResponse } from '@/lib/api/hooks/attendance';
import { useTranslations } from 'next-intl';
import ImageViewer from '@/components/ImageViewer';
import { createEventSource } from '@/lib/realtime/event-source';
import { useQueryClient } from '@tanstack/react-query';

interface Props {
  sessionId: string;
  students: StudentAttendanceRecord[];
  onStatusChange: (studentId: string, status: 'present' | 'late' | 'absent' | 'excused') => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  totalStudents: number;
}

const STATUS_OPTIONS: { value: 'present' | 'late' | 'absent' | 'excused'; labelVi: string; labelEn: string; color: string; glowColor: string }[] = [
  { value: 'present', labelVi: 'Có mặt', labelEn: 'Present', color: '#10b981', glowColor: 'rgba(16, 185, 129, 0.4)' },
  { value: 'late', labelVi: 'Đi trễ', labelEn: 'Late', color: '#f59e0b', glowColor: 'rgba(245, 158, 11, 0.4)' },
  { value: 'absent', labelVi: 'Vắng', labelEn: 'Absent', color: '#ef4444', glowColor: 'rgba(239, 68, 68, 0.4)' },
  { value: 'excused', labelVi: 'Có phép', labelEn: 'Excused', color: '#3b82f6', glowColor: 'rgba(59, 130, 246, 0.4)' },
];

export default function AttendanceTable({ sessionId, students, onStatusChange, searchQuery, onSearchChange, totalStudents }: Props) {
  const t = useTranslations('Admin.AttendanceTable');
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'idle'>('idle');
  const [recentlyUpdatedIds, setRecentlyUpdatedIds] = useState<string[]>([]);
  const queryClient = useQueryClient();

  // SSE Real-time Updates for check-ins
  useEffect(() => {
    if (!sessionId) return;

    // Connect to Lecturer SSE stream
    const closeSse = createEventSource(`/attendance/sessions/${encodeURIComponent(sessionId)}/live`, {
      types: ['attendance-update', 'ping'],
      onOpen: () => {
        setConnectionStatus('connected');
      },
      onClose: () => {
        setConnectionStatus('idle');
      },
      onEvent: (message) => {
        if (message.type === 'attendance-update') {
          const update = message.data as {
            studentId: string;
            fullName?: string;
            username?: string;
            status: 'present' | 'late' | 'absent' | 'excused';
            checkedInAt?: string;
            checkInMethod?: 'SELF_CHECKIN' | 'MANUAL';
            attendanceId?: string;
          };

          if (update && update.studentId) {
            // 1. Highlight student row for 3.5s
            setRecentlyUpdatedIds((prev) => [...prev, update.studentId]);
            setTimeout(() => {
              setRecentlyUpdatedIds((prev) => prev.filter((id) => id !== update.studentId));
            }, 3500);

            // 2. Optimistic cache update in React Query for instant UI reaction
            queryClient.setQueryData<SessionAttendanceDetailResponse>(
              ['session-attendance', sessionId],
              (old) => {
                if (!old) return old;
                const studentExists = old.students.some((s) => s.studentId === update.studentId);
                if (!studentExists) return old;

                const prevStudent = old.students.find((s) => s.studentId === update.studentId);
                const wasPresent = prevStudent?.status === 'present';
                const isNowPresent = update.status === 'present';

                return {
                  ...old,
                  summary: {
                    ...old.summary,
                    presentCount: !wasPresent && isNowPresent ? old.summary.presentCount + 1 : old.summary.presentCount,
                    pendingCount: Math.max(0, old.summary.pendingCount - (prevStudent?.status === 'pending' ? 1 : 0)),
                    absentCount: prevStudent?.status === 'absent' && isNowPresent ? Math.max(0, old.summary.absentCount - 1) : old.summary.absentCount,
                  },
                  students: old.students.map((st) =>
                    st.studentId === update.studentId
                      ? {
                          ...st,
                          status: update.status,
                          checkedInAt: update.checkedInAt || new Date().toISOString(),
                          checkInMethod: update.checkInMethod || 'SELF_CHECKIN',
                          attendanceId: update.attendanceId || st.attendanceId,
                        }
                      : st
                  ),
                };
              }
            );
          }

          // 4. Invalidate query to guarantee perfect sync with database
          queryClient.invalidateQueries({ queryKey: ['session-attendance', sessionId] });
        }
      }
    });

    return () => {
      closeSse();
      setConnectionStatus('idle');
    };
  }, [sessionId, queryClient]);

  const filteredStudents = students.filter((student) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      student.mssv.toLowerCase().includes(q) ||
      student.name.toLowerCase().includes(q) ||
      student.email.toLowerCase().includes(q)
    );
  });

  const getMethodLabel = (method: StudentAttendanceRecord['checkInMethod']) => {
    if (method === 'SELF_CHECKIN') return 'AI';
    if (method === 'MANUAL') return t('manual') || 'Manual';
    return '—';
  };

  const getMethodColor = (method: StudentAttendanceRecord['checkInMethod']) => {
    if (method === 'SELF_CHECKIN') return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
    if (method === 'MANUAL') return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
    return 'bg-surface-input text-text-muted border-surface-border';
  };

  return (
    <>
      <div className="bg-surface-card rounded-2xl border-2 border-surface-border shadow-sm trans-color overflow-hidden flex-1 flex flex-col min-h-0">
        {/* Table Header Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-surface-border shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/15 flex items-center justify-center">
              <PiUsers size={20} className="text-amber-600" />
            </div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-heading text-[16px] font-extrabold text-text-primary">
                {t('studentAttendance') || 'Student Attendance'}
              </h3>
              <span className="px-2.5 py-1 rounded-full text-[12px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
                {totalStudents} {t('students') || 'Students'}
              </span>

              {/* Realtime Live Pulse Indicator */}
              {connectionStatus === 'connected' && (
                <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[11px] font-extrabold">
                  <PiBroadcast className="animate-pulse text-emerald-500" size={14} />
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span>LIVE</span>
                </div>
              )}
              {connectionStatus === 'connecting' && (
                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 border border-amber-200 text-amber-600 text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Connecting...</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center bg-surface-bg rounded-xl px-3 py-2 border border-surface-border trans-all focus-within:border-amber-400 focus-within:shadow-[0_0_0_3px_rgba(245,158,11,0.1)]">
            <PiMagnifyingGlass className="text-text-muted mr-2 shrink-0" size={16} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('searchPlaceholder') || 'Search...'}
              className="bg-transparent border-none outline-none text-[13px] text-text-primary w-48 placeholder:text-text-muted"
            />
          </div>
        </div>

        {/* Scrollable Table */}
        <div className="overflow-auto custom-scrollbar flex-1 relative">
          <table className="w-full relative min-w-[800px]">
            <thead className="sticky top-0 z-10 bg-surface-input shadow-[0_1px_3px_rgba(0,0,0,0.05)] backdrop-blur-sm">
              <tr className="border-b border-surface-border">
                <th className="text-center px-3 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted w-12">#</th>
                <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('mssv') || 'MSSV'}</th>
                <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('student') || 'Student'}</th>
                <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('time') || 'Time'}</th>
                <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted">{t('method') || 'Method'}</th>
                <th className="text-center px-4 py-3.5 text-[11px] uppercase tracking-wider font-bold text-text-muted min-w-[320px]">{t('attendance') || 'Attendance'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((student, idx) => {
                const currentStatus = student.status;
                const showPhotoBtn = student.checkInMethod === 'SELF_CHECKIN' && student.attendanceId;
                const isRecentlyUpdated = recentlyUpdatedIds.includes(student.studentId);
                
                return (
                  <tr key={student.studentId} className={clsx(
                    "trans-color transition-all duration-500",
                    isRecentlyUpdated
                      ? "bg-emerald-100/70 dark:bg-emerald-500/20 ring-2 ring-emerald-500/80 shadow-md"
                      : (idx % 2 === 1 ? "bg-surface-input/40 hover:bg-amber-50/50 dark:hover:bg-amber-500/5" : "hover:bg-amber-50/50 dark:hover:bg-amber-500/5"),
                    idx < filteredStudents.length - 1 && "border-b border-surface-border/40"
                  )}>
                    <td className="text-center px-3 py-4">
                      <span className="text-[12px] font-bold text-text-muted/60">{idx + 1}</span>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-[13px] font-mono font-bold text-text-muted">{student.mssv}</span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-[14px] font-extrabold flex-shrink-0 shadow-md"
                            style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}>
                          {student.name.charAt(0)}
                        </div>
                        <div>
                          <p className="text-[14px] font-bold text-text-primary flex items-center gap-1.5">
                            {student.name}
                            {isRecentlyUpdated && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-emerald-500 text-white animate-pulse">
                                Vừa check-in
                              </span>
                            )}
                          </p>
                          <p className="text-[12px] font-medium text-text-muted truncate max-w-[180px]">{student.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-[13px] font-bold text-text-secondary">
                        {student.checkedInAt ? new Date(student.checkedInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-4 flex flex-col gap-1 items-start">
                      <span className={clsx(
                        "px-2.5 py-1 rounded-md text-[11px] font-bold border",
                        getMethodColor(student.checkInMethod)
                      )}>
                        {getMethodLabel(student.checkInMethod)}
                      </span>
                      {showPhotoBtn && (
                        <button
                          onClick={() => setSelectedPhoto(student.attendanceId!)}
                          className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 px-2.5 py-1 rounded-md border border-blue-200 dark:border-blue-500/20 hover:bg-blue-100 dark:hover:bg-blue-500/30 flex items-center gap-1 mt-1 trans-all cursor-pointer shadow-sm active:scale-95"
                        >
                          <PiImageDuotone /> Photo
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                        {STATUS_OPTIONS.map((opt) => {
                          const isActive = currentStatus === opt.value;
                          return (
                            <button
                              key={opt.value}
                              onClick={() => onStatusChange(student.studentId, opt.value)}
                              className={clsx(
                                "px-3 py-1.5 rounded-lg text-[11px] font-extrabold trans-all cursor-pointer border",
                                isActive
                                  ? "text-white scale-105"
                                  : "bg-surface-input text-text-muted border-surface-border hover:scale-105 hover:bg-surface-card-hover"
                              )}
                              style={isActive ? {
                                background: opt.color,
                                borderColor: opt.color,
                                boxShadow: `0 0 12px ${opt.glowColor}`,
                              } : undefined}
                            >
                              {t(opt.value)}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredStudents.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-text-muted text-[14px]">
                    {t('noStudentsFound')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {selectedPhoto && <ImageViewer attendanceId={selectedPhoto} onClose={() => setSelectedPhoto(null)} />}
    </>
  );
}
