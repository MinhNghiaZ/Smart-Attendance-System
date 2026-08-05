"use client";
import { PiMagnifyingGlass, PiFunnel } from 'react-icons/pi';
import AssignedClassesTable from './_components/AssignedClassesTable';
import { ASSIGNED_CLASSES } from './_utils';
import { useTranslations, useLocale } from 'next-intl';

export default function LecturerClassesPage() {
  const language = useLocale();
  const tLecturer = useTranslations('Lecturer');
  const tAdmin = useTranslations('Admin');

  return (
    <div className="h-full flex flex-col gap-6 relative">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in-up shrink-0">
        <div>
          <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">{tLecturer("lecturerClassesTitle")}</h1>
          <p className="text-text-muted text-sm mt-1">{tLecturer("lecturerClassesSubtitle")}</p>
        </div>
        <div className="flex gap-3">
          <div className="flex items-center bg-surface-card rounded-2xl px-4 py-2.5 border border-surface-border trans-all focus-within:border-accent shadow-sm w-56">
            <PiMagnifyingGlass className="text-text-muted mr-2" size={18} />
            <input type="text" placeholder={language === 'vi' ? 'Tìm lớp học...' : 'Search classes...'}
              className="bg-transparent border-none outline-none text-sm text-text-primary w-full" />
          </div>
          <button className="flex items-center gap-2 bg-surface-card border border-surface-border text-text-primary px-4 py-2.5 rounded-2xl text-sm font-semibold hover:bg-surface-card-hover hover:border-surface-border trans-all shadow-sm">
            <PiFunnel size={18} />
            {tAdmin("filter")}
          </button>
        </div>
      </div>

      <AssignedClassesTable classes={ASSIGNED_CLASSES} />
    </div>
  );
}
