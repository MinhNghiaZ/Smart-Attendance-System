"use client";

import StatsGrid from './_components/StatsGrid';
import ClassMonitorTable from './_components/ClassMonitorTable';
import { STATS, ACTIVE_CLASSES } from './_utils';
import { useLanguage } from '@/context/LanguageContext';

export default function AdminDashboard() {
  const { t, language } = useLanguage();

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
          <button className="text-white px-5 py-2.5 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"
                  style={{ background: 'linear-gradient(135deg, #6366f1, #4f46e5)', boxShadow: '0 4px 15px rgba(99, 102, 241, 0.3)' }}>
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
