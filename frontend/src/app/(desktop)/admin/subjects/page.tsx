"use client";
import { useState } from 'react';
import { PiPlus, PiMagnifyingGlass, PiBookOpen, PiCalendar } from 'react-icons/pi';
import { MOCK_SUBJECTS, MOCK_SEMESTERS } from './_utils';
import SubjectsTable from './_components/SubjectsTable';
import SemestersTable from './_components/SemestersTable';
import { useLanguage } from '@/context/LanguageContext';

export default function SubjectsPage() {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'subjects' | 'semesters'>('subjects');
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <div className="p-4 sm:p-8 space-y-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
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
              className="w-full sm:w-64 pl-11 pr-4 py-2.5 rounded-2xl bg-surface-input border border-surface-border/50 text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent trans-all"
            />
          </div>
          <button className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl font-semibold text-sm trans-all active:scale-95 bg-accent text-white hover:bg-accent-hover shadow-lg hover:shadow-accent/25">
            <PiPlus size={18} />
            <span>{t("add")} {activeTab === 'subjects' ? (language === 'vi' ? 'Môn' : 'Subject') : (language === 'vi' ? 'Học kỳ' : 'Semester')}</span>
          </button>
        </div>
      </div>

      <div className="flex gap-2 p-1 bg-surface-input rounded-2xl w-fit border border-surface-border/50">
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

      <div className="animate-fade-in-up">
        {activeTab === 'subjects' ? (
          <SubjectsTable subjects={MOCK_SUBJECTS.filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()) || s.code.toLowerCase().includes(searchQuery.toLowerCase()))} />
        ) : (
          <SemestersTable semesters={MOCK_SEMESTERS.filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()))} />
        )}
      </div>
    </div>
  );
}
