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
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-fade-in-up">
        <div>
          <h1 className="font-heading text-3xl md:text-4xl font-bold text-text-primary tracking-tight">{t("adminDashboardTitle")}</h1>
          <p className="text-text-muted text-sm mt-1 font-medium">{t("adminDashboardSubtitle")}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-text-muted">
            <strong className="text-text-secondary">{formattedDate}</strong>
          </span>
          <button className="text-white bg-accent hover:bg-accent-dark px-4 py-2 rounded-lg text-sm font-semibold trans-all active:scale-95 shadow-sm box-glow">
            {t("adminDashboardExport")}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <StatsGrid stats={STATS} />

      {/* Class Monitor Table */}
      <ClassMonitorTable classes={ACTIVE_CLASSES} />
    </div>
  );
}
