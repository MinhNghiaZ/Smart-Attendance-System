"use client";

import StatsGrid from './_components/StatsGrid';
import TodayScheduleTable from './_components/TodayScheduleTable';
import { LECTURER_STATS, TODAY_CLASSES } from './_utils';
import { useTranslations, useLocale } from 'next-intl';

export default function LecturerDashboard() {
  const t = useTranslations('Lecturer');
  const language = useLocale();

  const formattedDate = new Date().toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="flex flex-col h-full space-y-5">
      {/* Page Header & Stats inline */}
      <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-5 animate-fade-in-up">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text-primary tracking-tight">{t("lecturerDashboardTitle")}</h1>
          <div className="flex items-center gap-3 mt-1.5">
            <p className="text-text-muted text-sm font-medium">{t("lecturerDashboardSubtitle")}</p>
            <span className="w-1.5 h-1.5 rounded-full bg-surface-border"></span>
            <span className="text-sm text-text-secondary font-bold">{formattedDate}</span>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <StatsGrid stats={LECTURER_STATS} />
          <button className="text-white bg-amber-500 hover:bg-amber-600 px-4 py-2 rounded-xl text-sm font-bold trans-all active:scale-95 shadow-[0_0_15px_rgba(245,158,11,0.2)] hover:shadow-[0_0_20px_rgba(245,158,11,0.4)] h-[52px] flex items-center justify-center">
            {t("lecturerDashboardExport")}
          </button>
        </div>
      </div>

      {/* Today Schedule */}
      <div className="flex-1 min-h-0">
        <TodayScheduleTable classes={TODAY_CLASSES} />
      </div>
    </div>
  );
}
