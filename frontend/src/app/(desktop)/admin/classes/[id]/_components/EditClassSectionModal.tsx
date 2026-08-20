'use client';

import { useState, useEffect } from 'react';
import { PiX, PiPencilSimple, PiFloppyDisk, PiSpinner, PiUser } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useUpdateClassSection } from '@/lib/api/hooks/classes';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sectionId: string;
  currentLecturerId?: string;
  currentLecturerName?: string;
}

export default function EditClassSectionModal({ isOpen, onClose, sectionId, currentLecturerId, currentLecturerName }: Props) {
  const t = useTranslations('Admin.EditClassSectionModal');
  const [lecturerId, setLecturerId] = useState('');

  const updateClassSectionMutation = useUpdateClassSection();

  const { data: lecturersRes, isLoading: isLoadingLecturers } = useQuery({
    queryKey: ['lecturers-list'],
    queryFn: async () => {
      const res = await apiClient.get('/users?role=lecturer&limit=100');
      return res.data;
    },
    enabled: isOpen,
  });

  useEffect(() => {
    if (isOpen) {
      setLecturerId(currentLecturerId || '');
    }
  }, [isOpen, currentLecturerId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lecturerId) {
      toast.error(t('selectLecturerRequired'));
      return;
    }

    try {
      await updateClassSectionMutation.mutateAsync({
        sectionId,
        data: { lecturerId },
      });
      toast.success(t('success'));
      onClose();
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('error')
      );
    }
  };

  const lecturers = (lecturersRes as any)?.data || [];

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[500px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiPencilSimple size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t('title')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {t('selectLecturer')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiUser className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <select
                    value={lecturerId}
                    onChange={(e) => setLecturerId(e.target.value)}
                    required
                    disabled={isLoadingLecturers}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all disabled:opacity-50 appearance-none"
                  >
                    <option value="" disabled>-- {t('selectLecturer')} --</option>
                    {lecturers.map((lec: any) => (
                      <option key={lec.userId} value={lec.userId}>
                        {lec.fullName} ({lec.username})
                      </option>
                    ))}
                  </select>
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
                type="submit"
                disabled={updateClassSectionMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {updateClassSectionMutation.isPending ? (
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
