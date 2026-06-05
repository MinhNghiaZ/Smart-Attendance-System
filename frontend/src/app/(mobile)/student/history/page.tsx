'use client';

import { useState } from 'react';
import MobileHeader from '@/components/layout/student/MobileHeader';
import AttendanceSummary from './_components/AttendanceSummary';
import HistoryList from './_components/HistoryList';
import { MOCK_ATTENDANCE_RECORDS, computeSummaryStats } from './_utils';
import type { FilterStatus } from './_types';
import { useLanguage } from '@/context/LanguageContext';

export default function HistoryPage() {
  const [filter, setFilter] = useState<FilterStatus>('all');
  const stats = computeSummaryStats(MOCK_ATTENDANCE_RECORDS);
  const { t, language, setLanguage } = useLanguage();

  return (
    <div className="min-h-screen bg-[#f0f6ff]">
      {/* Header with gradient */}
      <div
        className="px-5 pt-12 pb-14"
        style={{
          background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
          borderRadius: '0 0 1.5rem 1.5rem',
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-heading text-xl font-bold text-white tracking-tight">
              {t("historyTitle")}
            </h1>
            <p className="text-sm text-blue-200 mt-1">
              {t("historySubtitle")}
            </p>
          </div>
          <button
            onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25 overflow-hidden cursor-pointer"
            title={language === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
            aria-label="Đổi ngôn ngữ"
          >
            <img
              src={language === 'vi' ? '/flag-vn.svg' : '/flag-uk.svg'}
              alt={language === 'vi' ? 'Tiếng Việt' : 'English'}
              className="h-5 w-7 object-cover rounded shadow-sm"
            />
          </button>
        </div>
      </div>

      {/* Summary Cards (overlapping header) */}
      <AttendanceSummary stats={stats} />

      {/* History List with Filters */}
      <HistoryList
        records={MOCK_ATTENDANCE_RECORDS}
        filter={filter}
        onFilterChange={setFilter}
      />
    </div>
  );
}
