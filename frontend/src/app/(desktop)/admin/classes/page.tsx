"use client";
import { useState } from 'react';
import { PiMagnifyingGlass, PiFunnel } from 'react-icons/pi';
import ClassesTable from './_components/ClassesTable';
import { ALL_CLASSES, sortClasses } from './_utils';
import { useLanguage } from '@/context/LanguageContext';

export default function ClassesPage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');

  const filtered = sortClasses(ALL_CLASSES).filter(cls => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      cls.id.toLowerCase().includes(q) ||
      cls.name.toLowerCase().includes(q) ||
      cls.room.toLowerCase().includes(q) ||
      cls.lecturer.toLowerCase().includes(q)
    );
  });

  return (
    <div className="h-full flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 animate-fade-in-up">
        <div>
          <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">{t("adminClassesTitle")}</h1>
          <p className="text-text-muted text-sm mt-1">{t("adminClassesSubtitle")}</p>
        </div>
        <div className="flex gap-3">
          <div className="flex items-center bg-surface-card rounded-2xl px-4 py-2.5 border border-surface-border trans-all focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/10 w-56">
            <PiMagnifyingGlass className="text-text-muted mr-2 flex-shrink-0" size={18} />
            <input
              type="text"
              placeholder={t("searchClassPlaceholder")}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-transparent border-none outline-none text-sm text-text-primary placeholder-text-muted w-full"
            />
          </div>
          <button className="flex items-center gap-2 bg-surface-card border border-surface-border text-text-primary px-4 py-2.5 rounded-2xl text-sm font-semibold hover:bg-surface-card-hover trans-all">
            <PiFunnel size={18} />
            {t("filter")}
          </button>
        </div>
      </div>

      <ClassesTable classes={filtered} />
    </div>
  );
}
