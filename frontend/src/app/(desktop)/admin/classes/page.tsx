"use client";
import { useState } from 'react';
import { PiMagnifyingGlass, PiFunnel, PiPlus } from 'react-icons/pi';
import Link from 'next/link';
import ClassesTable from './_components/ClassesTable';
import AddClassSectionModal from './_components/AddClassSectionModal';
import { useClasses } from '@/lib/api/hooks/classes';
import { useTranslations } from 'next-intl';

export default function ClassesPage() {
  const t = useTranslations('Admin');
  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { data, isLoading } = useClasses(1, 100);

  const classes = data?.data || [];
  const filtered = classes.filter(cls => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    const code = cls.subject?.code?.toLowerCase() || '';
    const name = cls.subject?.name?.toLowerCase() || '';
    const lecturer = cls.lecturer?.fullName?.toLowerCase() || '';
    return code.includes(q) || name.includes(q) || lecturer.includes(q);
  });

  return (
    <div className="h-full flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 animate-fade-in-up">
        <div className="flex-1">
          <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">{t("adminClassesTitle")}</h1>
          <p className="text-text-muted text-sm mt-1">{t("adminClassesSubtitle")}</p>
        </div>

        <div className="flex gap-1.5 p-1 bg-surface-input rounded-xl border border-surface-border/50 shrink-0">
          <Link 
            href="/admin/classes"
            className="px-5 py-1.5 rounded-lg font-bold text-sm trans-all bg-accent text-white shadow-sm"
          >
            {t('classListTab')}
          </Link>
          <Link 
            href="/admin/setup-class"
            className="px-5 py-1.5 rounded-lg font-semibold text-sm trans-all text-text-muted hover:text-text-primary"
          >
            {t('quickSetupTab')}
          </Link>
        </div>

        <div className="flex gap-3 flex-1 justify-end">
          <div className="flex items-center bg-surface-card rounded-2xl px-4 py-2 border border-surface-border trans-all focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/10 w-56">
            <PiMagnifyingGlass className="text-text-muted mr-2 flex-shrink-0" size={18} />
            <input
              type="text"
              placeholder={t("searchClassPlaceholder")}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-transparent border-none outline-none text-sm text-text-primary placeholder-text-muted w-full"
            />
          </div>
          <button 
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-accent text-white px-4 py-2 rounded-2xl text-sm font-semibold hover:bg-accent/90 shadow-sm trans-all shrink-0"
          >
            <PiPlus size={18} />
            {t("quickAddClass")}
          </button>
        </div>
      </div>

      <ClassesTable classes={filtered} isLoading={isLoading} />

      <AddClassSectionModal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} />
    </div>
  );
}
