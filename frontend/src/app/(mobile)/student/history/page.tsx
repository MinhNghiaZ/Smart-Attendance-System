'use client';

import { useState, useMemo } from 'react';
import MobileHeader from '@/components/layout/student/MobileHeader';
import AttendanceSummary from './_components/AttendanceSummary';
import HistoryList from './_components/HistoryList';
import Select from '@/components/ui/Select';
import { MOCK_ATTENDANCE_RECORDS, computeSummaryStats, SEMESTERS, sortRecords } from './_utils';
import type { FilterStatus, SortOption } from './_types';
import { useTranslations, useLocale } from 'next-intl';
import { useLanguage } from '@/context/LanguageContext';

export default function HistoryPage() {
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [semester, setSemester] = useState<string>(SEMESTERS[0]);
  const [sort, setSort] = useState<SortOption>('date_desc');
  const { setLanguage } = useLanguage();
  const tStudent = useTranslations('Student');
  const language = useLocale();

  const semesterRecords = useMemo(() => {
    return MOCK_ATTENDANCE_RECORDS.filter(r => r.semester === semester);
  }, [semester]);

  const stats = useMemo(() => computeSummaryStats(semesterRecords), [semesterRecords]);

  const displayRecords = useMemo(() => {
    return sortRecords(semesterRecords, sort);
  }, [semesterRecords, sort]);

  return (
    <div className="min-h-screen bg-surface-bg trans-color">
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
              {tStudent("historyTitle")}
            </h1>
            <p className="text-sm text-blue-200 mt-1">
              {tStudent("historySubtitle")}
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

      {/* Controls */}
      <div className="px-5 mt-6 flex gap-3">
        <Select
          value={semester}
          onChange={setSemester}
          options={SEMESTERS.map(sem => ({ value: sem, label: sem }))}
          className="flex-1"
        />
        <Select
          value={sort}
          onChange={(val) => setSort(val as SortOption)}
          options={[
            { value: 'date_desc', label: language === 'vi' ? 'Mới nhất' : 'Newest' },
            { value: 'date_asc', label: language === 'vi' ? 'Cũ nhất' : 'Oldest' },
            { value: 'subject_asc', label: language === 'vi' ? 'Môn (A-Z)' : 'Subject (A-Z)' },
            { value: 'subject_desc', label: language === 'vi' ? 'Môn (Z-A)' : 'Subject (Z-A)' },
          ]}
          className="flex-1"
        />
      </div>

      {/* History List with Filters */}
      <HistoryList
        records={displayRecords}
        filter={filter}
        onFilterChange={setFilter}
      />
    </div>
  );
}
