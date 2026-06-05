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
  const { t } = useLanguage();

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
        <h1 className="font-heading text-xl font-bold text-white tracking-tight">
          {t("historyTitle")}
        </h1>
        <p className="text-sm text-blue-200 mt-1">
          {t("historySubtitle")}
        </p>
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
