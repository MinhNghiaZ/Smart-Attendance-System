'use client';

import { useState, useMemo } from 'react';
import MobileHeader from '@/components/layout/student/MobileHeader';
import AttendanceSummary from './_components/AttendanceSummary';
import HistoryList from './_components/HistoryList';
import Select from '@/components/ui/Select';
import { computeSummaryStats, sortRecords } from './_utils';
import type { FilterStatus, SortOption } from './_types';
import { useTranslations, useLocale } from 'next-intl';
import { useLanguage } from '@/context/LanguageContext';
import { useStudentAttendanceHistory } from '@/lib/api/hooks/attendance';
import { PiSpinnerGap } from 'react-icons/pi';

export default function HistoryPage() {
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [semester, setSemester] = useState<string>('');
  const [sort, setSort] = useState<SortOption>('date_desc');
  const { setLanguage } = useLanguage();
  const tStudent = useTranslations('Student');
  const language = useLocale();

  const { data: records = [], isLoading } = useStudentAttendanceHistory();

  // Extract unique semesters dynamically
  const availableSemesters = useMemo(() => {
    const s = Array.from(new Set(records.map((r: any) => r.semester)));
    return s.length > 0 ? s : ['Current Semester'];
  }, [records]);

  // Ensure selected semester is valid
  const currentSemester = useMemo(() => {
    if (availableSemesters.includes(semester)) return semester;
    return availableSemesters[0];
  }, [semester, availableSemesters]);

  const semesterRecords = useMemo(() => {
    return records.filter((r: any) => r.semester === currentSemester);
  }, [records, currentSemester]);

  const stats = useMemo(() => computeSummaryStats(semesterRecords), [semesterRecords]);

  const displayRecords = useMemo(() => {
    return sortRecords(semesterRecords, sort);
  }, [semesterRecords, sort]);

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-surface-bg">
        <PiSpinnerGap size={40} className="animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-surface-bg trans-color">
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
              {tStudent("HistoryPage.title")}
            </h1>
            <p className="text-sm text-blue-200 mt-1">
              {tStudent("HistoryPage.subtitle")}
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
          value={currentSemester}
          onChange={setSemester}
          options={availableSemesters.map(s => ({ value: s, label: s }))}
          className="flex-1"
        />
        <Select
          value={sort}
          onChange={(val) => setSort(val as SortOption)}
          options={[
            { value: 'date_desc', label: tStudent('HistoryPage.sortNewest') },
            { value: 'date_asc', label: tStudent('HistoryPage.sortOldest') },
            { value: 'subject_asc', label: tStudent('HistoryPage.sortSubjectAsc') },
            { value: 'subject_desc', label: tStudent('HistoryPage.sortSubjectDesc') },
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
