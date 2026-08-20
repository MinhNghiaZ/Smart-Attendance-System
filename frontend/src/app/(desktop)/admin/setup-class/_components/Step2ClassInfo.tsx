'use client';

import { useSemesters } from '@/lib/api/hooks/academic';
import { useUsers } from '@/lib/api/hooks/users';
import SearchableSelect from '@/components/ui/SearchableSelect';
import { useState } from 'react';

import { useTranslations } from 'next-intl';

export default function Step2ClassInfo({ data, update }: { data: any; update: any }) {
  const t = useTranslations('Admin');
  const [lecSearch, setLecSearch] = useState('');
  const [semSearch, setSemSearch] = useState('');

  const { data: semestersRes, isLoading: isLoadingSem } = useSemesters();
  const { data: usersRes, isLoading: isLoadingLec } = useUsers(1, 100, 'lecturer', lecSearch);

  const semesters = semestersRes?.data || [];
  const lecturers = usersRes?.data || [];

  const filteredSemesters = semesters.filter(s => {
    const isPast = new Date(s.semesterEndDate) < new Date() && !s.isActive;
    return !isPast && s.semesterName.toLowerCase().includes(semSearch.toLowerCase());
  });

  return (
    <div className="w-full grid grid-cols-2 gap-5">
      <div>
        <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">{t('qsSemester')}</label>
        <SearchableSelect
          options={filteredSemesters.map(s => ({ value: s.semesterId, label: s.semesterName }))}
          value={data.semesterId}
          onChange={val => update({ semesterId: val })}
          placeholder={t('qsSelectSemester')}
          searchPlaceholder={t('qsSearchSemester')}
          onSearchChange={setSemSearch}
          isLoading={isLoadingSem}
        />
      </div>

      <div>
        <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">{t('qsLecturer')}</label>
        <SearchableSelect
          options={lecturers.map(l => ({ value: l.userId, label: `${l.fullName} (${l.email})` }))}
          value={data.lecturerId}
          onChange={val => update({ lecturerId: val })}
          placeholder={t('qsSelectLecturer')}
          searchPlaceholder={t('qsSearchLecturer')}
          onSearchChange={setLecSearch}
          isLoading={isLoadingLec}
        />
      </div>
    </div>
  );
}
