'use client';

import { useState } from 'react';
import { PiX, PiPlus, PiFloppyDisk, PiBookOpen, PiCalendar, PiUser, PiSpinner } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import { useSubjects, useSemesters } from '@/lib/api/hooks/academic';
import { useUsers } from '@/lib/api/hooks/users';
import { useCreateClassSection } from '@/lib/api/hooks/classes';
import SearchableSelect from '@/components/ui/SearchableSelect';
import toast from 'react-hot-toast';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddClassSectionModal({ isOpen, onClose }: Props) {
  const t = useTranslations('Admin.AddClassSectionModal');
  
  const [subjectSearch, setSubjectSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');
  
  const [semesterSearch, setSemesterSearch] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  
  const [lecturerSearch, setLecturerSearch] = useState('');
  const [selectedLecturer, setSelectedLecturer] = useState('');

  const { data: subjectsData, isLoading: isLoadingSubjects } = useSubjects(1, 100, subjectSearch);
  const { data: semestersData, isLoading: isLoadingSemesters } = useSemesters();
  const { data: lecturersData, isLoading: isLoadingLecturers } = useUsers(1, 100, 'lecturer', lecturerSearch);

  const createClassSectionMutation = useCreateClassSection();

  const subjects = subjectsData?.data || [];
  const semesters = semestersData?.data || [];
  const lecturers = lecturersData?.data || [];

  // Filter out ended semesters unless active
  const now = new Date();
  const filteredSemesters = semesters.filter(s => {
    const isPast = new Date(s.semesterEndDate) < now && !s.isActive;
    const matchesSearch = s.semesterName.toLowerCase().includes(semesterSearch.toLowerCase());
    return !isPast && matchesSearch;
  });

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject) {
      toast.error(t('errorSubject'));
      return;
    }
    if (!selectedSemester) {
      toast.error(t('errorSemester'));
      return;
    }
    if (!selectedLecturer) {
      toast.error(t('errorLecturer'));
      return;
    }

    try {
      await createClassSectionMutation.mutateAsync({
        subjectId: selectedSubject,
        semesterId: selectedSemester,
        lecturerId: selectedLecturer,
      });
      toast.success(t('createSuccess'));
      setSelectedSubject('');
      setSelectedSemester('');
      setSelectedLecturer('');
      onClose();
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('createError')
      );
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[500px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col max-h-[90vh] overflow-visible">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiPlus size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t('title')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-visible">
            <div className="p-6 flex-1 space-y-5 overflow-visible">
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('subject')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiBookOpen className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <SearchableSelect
                    options={subjects.map(sub => ({ value: sub.subjectId, label: `${sub.name} (${sub.code})` }))}
                    value={selectedSubject}
                    onChange={setSelectedSubject}
                    onSearchChange={setSubjectSearch}
                    isLoading={isLoadingSubjects}
                    placeholder={t('selectSubjectPlaceholder')}
                    searchPlaceholder={t('searchSubjectPlaceholder')}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('semester')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiCalendar className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <SearchableSelect
                    options={filteredSemesters.map(sem => ({ value: sem.semesterId, label: sem.semesterName }))}
                    value={selectedSemester}
                    onChange={setSelectedSemester}
                    onSearchChange={setSemesterSearch}
                    isLoading={isLoadingSemesters}
                    placeholder={t('selectSemesterPlaceholder')}
                    searchPlaceholder={t('searchSemesterPlaceholder')}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('lecturer')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiUser className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <SearchableSelect
                    options={lecturers.map(lec => ({ value: lec.userId, label: `${lec.fullName} (${lec.email})` }))}
                    value={selectedLecturer}
                    onChange={setSelectedLecturer}
                    onSearchChange={setLecturerSearch}
                    isLoading={isLoadingLecturers}
                    placeholder={t('selectLecturerPlaceholder')}
                    searchPlaceholder={t('searchLecturerPlaceholder')}
                  />
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0 rounded-b-3xl">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={createClassSectionMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {createClassSectionMutation.isPending ? (
                  <PiSpinner className="animate-spin" size={18} />
                ) : (
                  <PiFloppyDisk size={18} />
                )}
                {t('save')}
              </button>
            </div>
          </form>
          
        </div>
      </div>
    </>
  );
}
