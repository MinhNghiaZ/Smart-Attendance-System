"use client";
import { useTranslations } from 'next-intl';
import { PiCheckCircleDuotone, PiClockDuotone, PiXCircleDuotone, PiUsersDuotone } from 'react-icons/pi';
import type { AttendanceSummary } from '@/lib/api/hooks/attendance';

interface Props {
  summary: AttendanceSummary;
}

export default function AttendanceReport({ summary }: Props) {
  const t = useTranslations('Admin.AttendanceTable');
  const tReport = useTranslations('Admin.AttendanceReport');

  return (
    <div className="bg-surface-card rounded-2xl p-5 border border-surface-border shadow-sm animate-fade-in-up stagger-3">
      <h3 className="font-heading text-lg font-extrabold text-text-primary mb-4 flex items-center gap-2">
        <PiUsersDuotone className="text-amber-500" size={22} />
        {tReport('sessionSummary')}
      </h3>
      
      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold mb-1">
            <PiCheckCircleDuotone size={18} />
            <span className="text-xs">{t('present') || 'Present'}</span>
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 font-heading">
            {summary.presentCount}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-100 dark:border-amber-500/20">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold mb-1">
            <PiClockDuotone size={18} />
            <span className="text-xs">{t('late') || 'Late'}</span>
          </div>
          <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-300 font-heading">
            {summary.lateCount}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20">
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold mb-1">
            <PiXCircleDuotone size={18} />
            <span className="text-xs">{t('absent') || 'Absent'}</span>
          </div>
          <p className="text-2xl font-extrabold text-red-700 dark:text-red-300 font-heading">
            {summary.absentCount}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-surface-input border border-surface-border">
          <div className="flex items-center gap-2 text-text-secondary font-bold mb-1">
            <PiUsersDuotone size={18} />
            <span className="text-xs">{tReport('total')}</span>
          </div>
          <p className="text-2xl font-extrabold text-text-primary font-heading">
            {summary.totalStudents}
          </p>
        </div>
      </div>
    </div>
  );
}
