"use client";
import { useState } from 'react';
import { PiPlus, PiMagnifyingGlass, PiBookOpen, PiCalendar } from 'react-icons/pi';
import { useSubjects, useSemesters } from '@/lib/api/hooks/academic';
import SubjectsTable from './_components/SubjectsTable';
import SemestersTable from './_components/SemestersTable';
import { useTranslations } from 'next-intl';
import AddSubjectModal from './_components/AddSubjectModal';
import AddSemesterModal from './_components/AddSemesterModal';

export default function SubjectsPage() {
  const t = useTranslations('Admin');
  const [activeTab, setActiveTab] = useState<'subjects' | 'semesters'>('subjects');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { data: subjectsRes } = useSubjects();
  const { data: semestersRes } = useSemesters();

  const subjects = (subjectsRes?.data || []).map((s: any) => ({
    ...s,
    sectionsCount: s.sectionsCount || 0
  }));

  const semesters = (semestersRes?.data || []).map((s: any) => ({
    ...s,
    // Add any mapped properties if needed
  }));

  return (
    <div className="h-full flex flex-col gap-6 relative">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 animate-fade-in-up">
        <div>
          <h1 className="text-3xl font-heading font-bold text-text-primary">{t("adminSidebarSubjects")}</h1>
          <p className="text-text-secondary mt-1">{t("adminSubjectsSubtitle")}</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <div className="relative group">
            <PiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-accent trans-color" size={20} />
            <input 
              type="text" 
              placeholder={`${t("search")} ${activeTab === 'subjects' ? t("subjectSingular") : t("semesterSingular")}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-56 pl-11 pr-4 py-2.5 rounded-2xl bg-surface-input border border-surface-border/50 text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent trans-all"
            />
          </div>
          <button onClick={() => setIsAddOpen(true)} className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl font-semibold text-sm trans-all active:scale-95 bg-accent text-white hover:bg-accent-hover shadow-lg hover:shadow-accent/25">
            <PiPlus size={18} />
            <span>{t("add")} {activeTab === 'subjects' ? t("subjectSingular") : t("semesterSingular")}</span>
          </button>
        </div>
      </div>

      <div className="flex gap-2 p-1 bg-surface-input rounded-2xl w-fit border border-surface-border/50 shrink-0">
        <button 
          onClick={() => setActiveTab('subjects')}
          className={`flex items-center gap-2 px-6 py-2 rounded-xl font-medium text-sm trans-all ${activeTab === 'subjects' ? 'bg-surface-card text-accent shadow-sm' : 'text-text-muted hover:text-text-primary'}`}
        >
          <PiBookOpen size={16} />
          {t("subjects")}
        </button>
        <button 
          onClick={() => setActiveTab('semesters')}
          className={`flex items-center gap-2 px-6 py-2 rounded-xl font-medium text-sm trans-all ${activeTab === 'semesters' ? 'bg-surface-card text-accent shadow-sm' : 'text-text-muted hover:text-text-primary'}`}
        >
          <PiCalendar size={16} />
          {t("semesters")}
        </button>
      </div>

      <div className="animate-fade-in-up flex-1 flex flex-col min-h-0">
        {activeTab === 'subjects' ? (
          <SubjectsTable subjects={subjects.filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()) || s.code.toLowerCase().includes(searchQuery.toLowerCase()))} />
        ) : (
          <SemestersTable semesters={semesters.filter(s => s.semesterName.toLowerCase().includes(searchQuery.toLowerCase()))} />
        )}
      </div>

      {activeTab === 'subjects' ? (
        <AddSubjectModal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} />
      ) : (
        <AddSemesterModal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} />
      )}
    </div>
  );
}
