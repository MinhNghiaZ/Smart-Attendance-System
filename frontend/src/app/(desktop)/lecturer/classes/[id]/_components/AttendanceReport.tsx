"use client";
import { useTranslations } from 'next-intl';
import clsx from 'clsx';
import type { AttendanceSummary } from '@/lib/api/hooks/attendance';

interface Props {
  summary: AttendanceSummary;
}

/**
 * Ultra-compact single-line attendance-rate pill for the session toolbar.
 */
export default function AttendanceReport({ summary }: Props) {
  const t = useTranslations('Lecturer.ClassDetailPage');

  const total = summary.totalStudents || 0;
  const attended = summary.presentCount + summary.lateCount;
  const rate = total > 0 ? Math.round((attended / total) * 100) : 0;

  const tone =
    rate >= 80
      ? { text: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' }
      : rate >= 50
      ? { text: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' }
      : { text: 'text-red-600 dark:text-red-400', bar: 'bg-red-500' };

  return (
    <div
      className="bg-surface-card rounded-xl border border-surface-border shadow-2xs px-3 py-1.5 flex items-center gap-2.5 shrink-0 h-9"
      title={`${t('attendanceRate')}: ${rate}% (${attended}/${total})`}
    >
      <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted hidden sm:inline">
        {t('attendanceRate')}
      </span>
      <span className={clsx('text-sm font-heading font-extrabold leading-none', tone.text)}>
        {rate}%
      </span>
      <div className="w-14 h-1.5 bg-surface-input rounded-full overflow-hidden shrink-0">
        <div
          className={clsx('h-full rounded-full transition-all duration-500', tone.bar)}
          style={{ width: `${Math.min(100, rate)}%` }}
        />
      </div>
      <span className="text-[11px] font-bold text-text-secondary font-mono whitespace-nowrap">
        {attended}/{total}
      </span>
    </div>
  );
}
