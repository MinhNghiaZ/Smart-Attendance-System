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
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-fade-in-up">
        <div>
          <h1 className="font-heading text-3xl md:text-4xl font-bold text-text-primary tracking-tight">{t("lecturerDashboardTitle")}</h1>
          <p className="text-text-muted text-sm mt-1 font-medium">{t("lecturerDashboardSubtitle")}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-text-muted">
            <strong className="text-text-secondary">{formattedDate}</strong>
          </span>
          <button className="text-white bg-teal-500 hover:bg-teal-600 px-4 py-2 rounded-lg text-sm font-semibold trans-all active:scale-95 shadow-[0_0_15px_rgba(20,184,166,0.2)] hover:shadow-[0_0_20px_rgba(20,184,166,0.4)]">
            {t("lecturerDashboardExport")}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <StatsGrid stats={LECTURER_STATS} />

      {/* Today Schedule */}
      <TodayScheduleTable classes={TODAY_CLASSES} />
    </div>
  );
}
