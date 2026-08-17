"use client";

import { PiCheckCircleFill, PiWarningFill, PiXCircleFill, PiInfoFill } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import type { StudentStats } from '@/lib/api/hooks/dashboard';

export default function StudentStatsOverview({ stats }: { stats?: StudentStats }) {
  const t = useTranslations('Student');

  if (!stats) return null;

  return (
    <div className="px-5 mt-4 grid grid-cols-2 gap-3">
      <div className="bg-surface-card border border-surface-border p-3.5 rounded-2xl flex flex-col gap-1 shadow-sm">
        <div className="flex items-center gap-1.5 text-emerald-600 mb-1">
          <PiCheckCircleFill size={16} />
          <span className="text-[12px] font-bold uppercase">{t('present') || 'Present'}</span>
        </div>
        <span className="text-2xl font-black text-text-primary leading-none">{stats.totalPresent}</span>
      </div>
      
      <div className="bg-surface-card border border-surface-border p-3.5 rounded-2xl flex flex-col gap-1 shadow-sm">
        <div className="flex items-center gap-1.5 text-amber-500 mb-1">
          <PiWarningFill size={16} />
          <span className="text-[12px] font-bold uppercase">{t('late') || 'Late'}</span>
        </div>
        <span className="text-2xl font-black text-text-primary leading-none">{stats.totalLate}</span>
      </div>

      <div className="bg-surface-card border border-surface-border p-3.5 rounded-2xl flex flex-col gap-1 shadow-sm">
        <div className="flex items-center gap-1.5 text-red-500 mb-1">
          <PiXCircleFill size={16} />
          <span className="text-[12px] font-bold uppercase">{t('absent') || 'Absent'}</span>
        </div>
        <span className="text-2xl font-black text-text-primary leading-none">{stats.totalAbsent}</span>
      </div>

      <div className="bg-surface-card border border-surface-border p-3.5 rounded-2xl flex flex-col gap-1 shadow-sm">
        <div className="flex items-center gap-1.5 text-blue-500 mb-1">
          <PiInfoFill size={16} />
          <span className="text-[12px] font-bold uppercase">{t('excused') || 'Excused'}</span>
        </div>
        <span className="text-2xl font-black text-text-primary leading-none">{stats.totalExcused}</span>
      </div>

      <div className="col-span-2 bg-gradient-to-r from-blue-500 to-indigo-600 p-4 rounded-2xl flex items-center justify-between shadow-md text-white mt-1">
        <div className="flex flex-col">
          <span className="text-[12px] font-bold uppercase opacity-80">{t('overallAttendanceRate') || 'Overall Rate'}</span>
          <span className="text-3xl font-black">{stats.overallAttendanceRate}%</span>
        </div>
        <div className="flex flex-col text-right">
          <span className="text-[12px] font-bold uppercase opacity-80">{t('enrolledClasses') || 'Enrolled'}</span>
          <span className="text-xl font-bold">{stats.enrolledCoursesCount}</span>
        </div>
      </div>
    </div>
  );
}
