"use client";

import StatsGrid from './_components/StatsGrid';
import ClassMonitorTable from './_components/ClassMonitorTable';
import { STATS, ACTIVE_CLASSES } from './_utils';
import { useTranslations, useLocale } from 'next-intl';

export default function AdminDashboard() {
  const t = useTranslations('Admin');
  const language = useLocale();

  const formattedDate = new Date('2026-05-11').toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="flex flex-col h-full space-y-5">
      {/* Page Header & Stats inline */}
      <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-5 animate-fade-in-up">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text-primary tracking-tight">{t("adminDashboardTitle")}</h1>
          <div className="flex items-center gap-3 mt-1.5">
            <p className="text-text-muted text-sm font-medium">{t("adminDashboardSubtitle")}</p>
            <span className="w-1.5 h-1.5 rounded-full bg-surface-border"></span>
            <span className="text-sm text-text-secondary font-bold">{formattedDate}</span>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <StatsGrid stats={STATS} />
          <button className="text-white bg-accent hover:bg-accent-dark px-4 py-2 rounded-xl text-sm font-bold trans-all active:scale-95 shadow-sm box-glow h-[52px] flex items-center justify-center">
            {t("adminDashboardExport")}
          </button>
        </div>
      </div>

      {/* Class Monitor Table */}
      <div className="flex-1 min-h-0">
        <ClassMonitorTable classes={ACTIVE_CLASSES} />
      </div>
    </div>
  );
}
