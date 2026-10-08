"use client";
import { useState } from 'react';
import { PiMagnifyingGlass, PiPlus, PiCaretDown, PiSpinnerGap, PiFileXls } from 'react-icons/pi';
import StudentsTable from './_components/StudentsTable';
import StudentDetailPanel from './_components/StudentDetailPanel';
import CreateStudentModal from './_components/CreateStudentModal';
import ImportStudentsModal from './_components/ImportStudentsModal';
import { useStudentPanel, useCreateModal } from './_hooks';
import { useTranslations, useLocale } from 'next-intl';
import { useClasses, useLecturerStudents } from '@/lib/api/hooks/classes';

export default function LecturerStudentsPage() {
  const language = useLocale();
  const t = useTranslations('Lecturer.StudentsPage');
  const { selectedStudent, isPanelOpen, openPanel, closePanel } = useStudentPanel();
  const { isModalOpen, openModal, closeModal } = useCreateModal();
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // 1. Fetch real class sections of the lecturer
  const { data: classesData, isLoading: isLoadingClasses } = useClasses(1, 100);
  const sections = (classesData?.data || []).map((s) => ({
    sectionId: s.sectionId,
    label: `${s.subject?.code || ''} - ${s.subject?.name || ''}`.trim(),
  }));

  // 2. Fetch real students for selected class or all classes
  const { data: students = [], isLoading: isLoadingStudents } = useLecturerStudents(
    sections,
    selectedClass,
  );

  const filteredStudents = students.filter((s) => {
    const q = searchQuery.toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || s.mssv.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  const isLoading = isLoadingClasses || isLoadingStudents;

  return (
    <div className="h-full flex flex-col gap-6 relative">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in-up shrink-0">
        <div>
          <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">
            {t('title')}
          </h1>
          <p className="text-text-muted text-sm mt-1">
            {t('subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsImportModalOpen(true)}
            disabled={sections.length === 0}
            className="flex items-center gap-2 bg-surface-card border border-surface-border text-text-primary px-4 py-2.5 rounded-2xl text-sm font-semibold hover:bg-surface-card-hover hover:border-amber-500/30 hover:text-amber-600 trans-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <PiFileXls size={18} className="text-emerald-600" />
            {t('importExcelBtn')}
          </button>
          <button
            onClick={openModal}
            disabled={sections.length === 0}
            className="flex items-center gap-2 text-white px-5 py-2.5 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', boxShadow: '0 4px 15px rgba(245, 158, 11, 0.3)' }}
          >
            <PiPlus size={16} />
            {t('createStudentBtn')}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 animate-fade-in-up shrink-0">
        {/* Class Dropdown */}
        <div className="relative">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            disabled={isLoadingClasses}
            className="appearance-none bg-surface-card border border-surface-border rounded-2xl px-4 py-2.5 pr-10 text-sm font-medium text-text-primary cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/20 trans-all min-w-[240px] shadow-sm disabled:opacity-50"
          >
            <option value="all">
              {t('allAssignedClasses')}
            </option>
            {sections.map((sec) => (
              <option key={sec.sectionId} value={sec.sectionId}>
                {sec.label}
              </option>
            ))}
          </select>
          <PiCaretDown size={14} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
        </div>

        {/* Search */}
        <div className="flex items-center bg-surface-card rounded-2xl px-4 py-2.5 border border-surface-border trans-all focus-within:border-accent shadow-sm flex-1 min-w-[200px] max-w-md">
          <PiMagnifyingGlass className="text-text-muted mr-2 flex-shrink-0" size={18} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="bg-transparent border-none outline-none text-sm text-text-primary w-full"
          />
        </div>

        {/* Count */}
        <div className="flex items-center px-4 py-2.5 rounded-2xl bg-accent/10 border border-accent/20">
          <span className="text-sm font-semibold text-accent">
            {isLoading ? (
              <span className="flex items-center gap-1.5">
                <PiSpinnerGap className="animate-spin" size={14} />
                {t('loading')}
              </span>
            ) : (
              `${filteredStudents.length} ${t('studentsCount')}`
            )}
          </span>
        </div>
      </div>

      {/* Table */}
      <StudentsTable students={filteredStudents} onEditStudent={openPanel} />

      {/* Detail Panel */}
      <StudentDetailPanel student={selectedStudent} isOpen={isPanelOpen} onClose={closePanel} />

      {/* Create Modal */}
      <CreateStudentModal
        isOpen={isModalOpen}
        onClose={closeModal}
        classes={sections}
        defaultSectionId={selectedClass !== 'all' ? selectedClass : sections[0]?.sectionId}
        onOpenImportExcel={() => setIsImportModalOpen(true)}
      />

      {/* Import Students Modal */}
      <ImportStudentsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        classes={sections}
        defaultSectionId={selectedClass !== 'all' ? selectedClass : sections[0]?.sectionId}
      />
    </div>
  );
}
