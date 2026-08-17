"use client";

import StatsGrid from './_components/StatsGrid';
import TodayScheduleTable from './_components/TodayScheduleTable';
import { useTranslations, useLocale } from 'next-intl';
import { useLecturerStats, useLecturerTodaySessions } from '@/lib/api/hooks/dashboard';

export default function LecturerDashboard() {
  const t = useTranslations('Lecturer');
  const language = useLocale();
  const { data: stats } = useLecturerStats();
  const { data: todayClasses } = useLecturerTodaySessions();

  const formattedDate = new Date().toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="flex flex-col h-full space-y-5">
      {/* Page Header & Stats inline */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 animate-fade-in-up">
        <div className="flex-shrink-0">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl font-bold text-text-primary tracking-tight">{t("lecturerDashboardTitle")}</h1>
            <span className="hidden xl:block text-xs text-text-secondary font-bold bg-surface-input px-2 py-1 rounded-md">{formattedDate}</span>
          </div>
          <p className="hidden xl:block text-text-muted text-xs mt-1 font-medium">{t("lecturerDashboardSubtitle")}</p>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <StatsGrid stats={stats} />
          <button className="flex-shrink-0 text-white bg-amber-500 hover:bg-amber-600 px-3 py-2 rounded-xl text-sm font-bold trans-all active:scale-95 shadow-[0_0_15px_rgba(245,158,11,0.2)] hover:shadow-[0_0_20px_rgba(245,158,11,0.4)] h-[48px] flex items-center justify-center">
            {t("lecturerDashboardExport")}
          </button>
        </div>
      </div>

      {/* Today Schedule */}
      <div className="flex-1 min-h-0">
        <TodayScheduleTable classes={todayClasses || []} />
      </div>
    </div>
  );
}
