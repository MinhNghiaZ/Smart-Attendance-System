"use client";
import { useState } from 'react';
import { PiCheckCircle, PiWarning, PiXCircle, PiChartBar, PiX, PiCalendarBlank, PiCalendar, PiCalendarDots } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import type { ClassSession } from '../_types';
import type { AttendanceSummary } from '@/lib/api/hooks/attendance';
import clsx from 'clsx';

interface Props {
  sessions: ClassSession[];
  selectedSessionId?: string | null;
  summary?: AttendanceSummary;
}

type ExportRange = 'day' | 'week' | 'month' | 'semester';

interface ExportModalProps {
  type: 'excel' | 'pdf';
  onClose: () => void;
  onConfirm: (range: ExportRange) => void;
}

function ExportModal({ type, onClose, onConfirm }: ExportModalProps) {
  const [selected, setSelected] = useState<ExportRange>('semester');

  const t = useTranslations('Admin.AttendanceReport');

  const ranges: { id: ExportRange; label: string; icon: React.ElementType; desc: string }[] = [
    { id: 'day',      label: t('exportByDay'),      icon: PiCalendarBlank, desc: t('exportByDayDesc') },
    { id: 'week',     label: t('exportByWeek'),     icon: PiCalendarBlank, desc: t('exportByWeekDesc') },
    { id: 'month',    label: t('exportByMonth'),    icon: PiCalendar,      desc: t('exportByMonthDesc') },
    { id: 'semester', label: t('exportBySemester'), icon: PiCalendarDots, desc: t('exportBySemesterDesc') },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-surface-card rounded-2xl p-6 w-full max-w-[420px] shadow-2xl border border-surface-border trans-color"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-[17px] font-extrabold text-text-primary">
              {type === 'excel' ? t('exportExcel') : t('exportPdf')}
            </h3>
            <p className="text-[13px] text-text-muted mt-0.5">
              {t('selectDateRange')}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted hover:text-text-primary trans-color">
            <PiX size={20} />
          </button>
        </div>

        {/* Range options */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          {ranges.map(range => {
            const Icon = range.icon;
            const isActive = selected === range.id;
            return (
              <button
                key={range.id}
                onClick={() => setSelected(range.id)}
                className={clsx(
                  "relative flex flex-col items-start gap-2 p-4 rounded-xl border trans-all text-left",
                  isActive
                    ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10 shadow-sm shadow-emerald-100"
                    : "border-surface-border bg-surface-bg hover:border-emerald-300 hover:bg-surface-card-hover"
                )}
              >
                {range.id === 'semester' && (
                  <span className="absolute top-2 right-2 text-[9px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                    {t('suggested')}
                  </span>
                )}
                <div className={clsx(
                  "w-8 h-8 rounded-lg flex items-center justify-center",
                  isActive ? "bg-emerald-600 text-white" : "bg-surface-input text-text-secondary"
                )}>
                  <Icon size={18} />
                </div>
                <div>
                  <p className={clsx("text-[14px] font-bold", isActive ? "text-emerald-700 dark:text-emerald-400" : "text-text-primary")}>
                    {range.label}
                  </p>
                  <p className="text-[12px] text-text-muted mt-0.5 leading-snug">{range.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-surface-border text-text-secondary text-sm font-semibold hover:bg-surface-card-hover trans-all">
            {t('cancel')}
          </button>
          <button
            onClick={() => { onConfirm(selected); onClose(); }}
            className="flex-1 py-2.5 rounded-xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-md"
            style={{ background: type === 'excel' ? 'linear-gradient(135deg, #0d9488, #0f766e)' : 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
          >
            {t('exportNow')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AttendanceReport({ sessions, selectedSessionId, summary }: Props) {
  const t = useTranslations('Admin.AttendanceReport');
  const [exportModal, setExportModal] = useState<'excel' | 'pdf' | null>(null);

  const selectedSession =
    sessions.find((s) => s.sessionId === selectedSessionId) || sessions[0];

  const totalPresent = summary
    ? summary.presentCount
    : selectedSession
    ? selectedSession.presentCount
    : sessions.reduce((sum, s) => sum + s.presentCount, 0);
  const totalLate = summary
    ? summary.lateCount
    : selectedSession
    ? selectedSession.lateCount
    : sessions.reduce((sum, s) => sum + s.lateCount, 0);
  const totalAbsent = summary
    ? summary.absentCount
    : selectedSession
    ? selectedSession.absentCount
    : sessions.reduce((sum, s) => sum + s.absentCount, 0);
  const totalStudents = summary
    ? summary.totalStudents
    : selectedSession
    ? selectedSession.totalStudents
    : totalPresent + totalLate + totalAbsent;

  const denominator = totalStudents > 0 ? totalStudents : totalPresent + totalLate + totalAbsent;

  const presentPercent = denominator > 0 ? Math.round((totalPresent / denominator) * 100) : 0;
  const latePercent = denominator > 0 ? Math.round((totalLate / denominator) * 100) : 0;
  const absentPercent = denominator > 0 ? Math.round((totalAbsent / denominator) * 100) : 0;

  const stats = [
    { label: t('present'), value: totalPresent, percent: presentPercent, color: '#10b981', icon: PiCheckCircle },
    { label: t('late'),    value: totalLate,    percent: latePercent,    color: '#f59e0b', icon: PiWarning },
    { label: t('absent'),  value: totalAbsent, percent: absentPercent,  color: '#ef4444', icon: PiXCircle },
  ];

  const handleConfirmExport = (range: ExportRange) => {
    // Placeholder – actual export logic goes here
    console.log('Export', exportModal, 'range:', range);
  };

  return (
    <>
      <div className="bg-surface-card rounded-xl border border-surface-border trans-color px-4 py-2 shrink-0 h-full flex items-center">
        <div className="flex items-center gap-4 w-full">
          {/* Stats section - inline */}
          <div className="flex items-center gap-4 flex-1 min-w-0">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="flex items-center gap-1.5">
                  <Icon size={16} style={{ color: stat.color }} className="shrink-0" />
                  <span className="text-[12px] font-semibold text-text-muted">{stat.label}</span>
                  <span className="text-[15px] font-heading font-extrabold text-text-primary leading-none">{stat.value}</span>
                  <span className="text-[11px] font-extrabold leading-none" style={{ color: stat.color }}>{stat.percent}%</span>
                </div>
              );
            })}
          </div>

          {/* Divider */}
          <div className="w-px h-5 bg-surface-border shrink-0" />

          {/* Export buttons - compact */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setExportModal('excel')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white trans-all hover:-translate-y-0.5 whitespace-nowrap"
              style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
              {t('excel')}
            </button>
            <button
              onClick={() => setExportModal('pdf')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-surface-border text-text-secondary bg-surface-bg hover:bg-surface-card-hover trans-all hover:-translate-y-0.5 whitespace-nowrap">
              PDF
            </button>
          </div>
        </div>
      </div>

      {/* Export Range Modal */}
      {exportModal && (
        <ExportModal
          type={exportModal}
          onClose={() => setExportModal(null)}
          onConfirm={handleConfirmExport}
        />
      )}
    </>
  );
}
