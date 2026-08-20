'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { PiX, PiUsers, PiFloppyDisk, PiMagnifyingGlass, PiSpinner } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import { useUsers } from '@/lib/api/hooks/users';
import { useEnrollStudents } from '@/lib/api/hooks/classes';
import toast from 'react-hot-toast';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  classId?: string;
}

export default function EnrollStudentsModal({ isOpen, onClose, classId: propClassId }: Props) {
  const params = useParams();
  const classId = propClassId || (params?.id as string);
  const t = useTranslations('Admin.EnrollStudentsModal');
  
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const { data: studentsData, isLoading } = useUsers(1, 100, 'student', debouncedSearch);
  const enrollStudentsMutation = useEnrollStudents();

  const students = studentsData?.data || [];

  const toggleStudent = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (selectedIds.length === 0) {
      toast.error(t('errorSelectStudent'));
      return;
    }

    try {
      await enrollStudentsMutation.mutateAsync({
        sectionId: classId,
        studentIds: selectedIds,
      });
      toast.success(t('enrollSuccess', { count: selectedIds.length }));
      setSelectedIds([]);
      onClose();
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('enrollError')
      );
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[600px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiUsers size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t('title')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
            <div>
              <div className="relative">
                <PiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                <input 
                  type="text" 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t('searchStudentPlaceholder')} 
                  className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" 
                />
              </div>
            </div>

            <div className="border border-surface-border rounded-xl overflow-hidden flex flex-col">
              <div className="bg-surface-input px-4 py-2 text-xs font-semibold text-text-muted border-b border-surface-border flex justify-between items-center">
                <span>{selectedIds.length} {t('selected', { count: selectedIds.length })}</span>
                {isLoading && <PiSpinner className="animate-spin text-accent" />}
              </div>
              <div className="max-h-60 overflow-y-auto custom-scrollbar p-2">
                {students.length === 0 && !isLoading ? (
                  <div className="p-4 text-center text-sm text-text-muted">
                    {t('noStudentsFound')}
                  </div>
                ) : (
                  students.map(student => {
                    const isSelected = selectedIds.includes(student.userId);
                    const displayName = student.fullName || student.username;
                    const initials = displayName.substring(0, 2).toUpperCase();
                    return (
                      <div 
                        key={student.userId}
                        onClick={() => toggleStudent(student.userId)}
                        className={`flex items-center justify-between p-2 rounded-lg cursor-pointer trans-all ${
                          isSelected ? 'bg-accent/10' : 'hover:bg-surface-card-hover'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                            isSelected ? 'bg-accent text-white' : 'bg-surface-input text-text-secondary border border-surface-border'
                          }`}>
                            {initials}
                          </div>
                          <div>
                            <p className={`text-sm font-semibold ${isSelected ? 'text-accent' : 'text-text-primary'}`}>
                              {displayName}
                            </p>
                            <p className="text-xs text-text-muted">{student.username}</p>
                          </div>
                        </div>
                        <input 
                          type="checkbox" 
                          checked={isSelected}
                          readOnly
                          className="w-4 h-4 rounded border-surface-border text-accent focus:ring-accent" 
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={enrollStudentsMutation.isPending}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
            >
              {enrollStudentsMutation.isPending ? (
                <PiSpinner className="animate-spin" size={18} />
              ) : (
                <PiFloppyDisk size={18} />
              )}
              {t('save')}
            </button>
          </div>
          
        </div>
      </div>
    </>
  );
}
