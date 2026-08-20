'use client';

import { PiBookOpen, PiCode } from 'react-icons/pi';
import { useSubjects } from '@/lib/api/hooks/academic';
import SearchableSelect from '@/components/ui/SearchableSelect';
import { useState } from 'react';

import { useTranslations } from 'next-intl';

export default function Step1Subject({ data, update }: { data: any; update: any }) {
  const t = useTranslations('Admin');
  const [search, setSearch] = useState('');
  const { data: subjectsRes, isLoading } = useSubjects(1, 100, search);
  const subjects = subjectsRes?.data || [];

  return (
    <div className="w-full space-y-4">
      {/* Mode toggle */}
      <div className="flex gap-1.5 p-1 bg-surface-input rounded-xl border border-surface-border/50 w-full">
        <button
          onClick={() => update({ isNewSubject: false })}
          className={`flex-1 py-2 rounded-lg text-sm trans-all
            ${!data.isNewSubject ? 'bg-accent text-white font-bold shadow-sm' : 'font-semibold text-text-muted hover:text-text-primary'}`}
        >
          {t('qsExistingSubject')}
        </button>
        <button
          onClick={() => update({ isNewSubject: true, subjectId: '' })}
          className={`flex-1 py-2 rounded-lg text-sm trans-all
            ${data.isNewSubject ? 'bg-accent text-white font-bold shadow-sm' : 'font-semibold text-text-muted hover:text-text-primary'}`}
        >
          {t('qsNewSubject')}
        </button>
      </div>

      {/* Select existing */}
      {!data.isNewSubject && (
        <div>
          <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">
            {t('qsSubjectAvailable')}
          </label>
          <SearchableSelect
            options={subjects.map(s => ({ value: s.subjectId, label: `${s.name} – ${s.code}` }))}
            value={data.subjectId}
            onChange={val => update({ subjectId: val })}
            placeholder={t('qsSearchSubject')}
            searchPlaceholder={t('qsSearchSubjectPlaceholder')}
            onSearchChange={setSearch}
            isLoading={isLoading}
          />
        </div>
      )}

      {/* Create new — 3 fields on one row */}
      {data.isNewSubject && (
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-3">
            <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">{t('qsSubjectCode')}</label>
            <div className="relative">
              <PiCode className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
              <input
                type="text"
                value={data.newSubjectCode}
                onChange={e => update({ newSubjectCode: e.target.value })}
                placeholder="CS201"
                className="w-full bg-surface-input border border-surface-border rounded-xl pl-9 pr-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent trans-all uppercase"
              />
            </div>
          </div>

          <div className="col-span-7">
            <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">{t('qsSubjectName')}</label>
            <div className="relative">
              <PiBookOpen className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
              <input
                type="text"
                value={data.newSubjectName}
                onChange={e => update({ newSubjectName: e.target.value })}
                placeholder={t('qsSubjectNamePlaceholder')}
                className="w-full bg-surface-input border border-surface-border rounded-xl pl-9 pr-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent trans-all"
              />
            </div>
          </div>

          <div className="col-span-2">
            <label className="block text-[11px] uppercase text-text-muted font-bold tracking-wider mb-2">{t('qsCredit')}</label>
            <input
              type="number"
              min="1"
              max="10"
              value={data.newSubjectCredit}
              onChange={e => update({ newSubjectCredit: parseInt(e.target.value) || 3 })}
              className="w-full bg-surface-input border border-surface-border rounded-xl px-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent trans-all"
            />
          </div>
        </div>
      )}
    </div>
  );
}
