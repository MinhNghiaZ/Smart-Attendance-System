"use client";

import StatsGrid from './_components/StatsGrid';
import TodayScheduleTable from './_components/TodayScheduleTable';
import { LECTURER_STATS, TODAY_CLASSES } from './_utils';
import { useLanguage } from '@/context/LanguageContext';

export default function LecturerDashboard() {
  const { t, language } = useLanguage();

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
          <button className="text-white px-5 py-2.5 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"
                  style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)', boxShadow: '0 4px 15px rgba(13, 148, 136, 0.3)' }}>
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
