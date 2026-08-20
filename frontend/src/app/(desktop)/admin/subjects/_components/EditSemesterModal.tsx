'use client';

import { useState, useEffect } from 'react';
import { PiX, PiPencilSimple, PiFloppyDisk, PiBookOpen, PiCode, PiCalendar, PiSpinner } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { Semester } from '@/lib/types/api';
import { useUpdateSemester, useUpdateSemesterStatus } from '@/lib/api/hooks/academic';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  semester: Semester | null;
}

export default function EditSemesterModal({ isOpen, onClose, semester }: Props) {
  const tAdmin = useTranslations('Admin.EditSemesterModal');

  // format date helper
  const formatDate = (dateString: string) => {
    if (!dateString) return '';
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  };

  const [code, setCode] = useState('');
  const [semesterName, setSemesterName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isActive, setIsActive] = useState(false);

  const updateSemesterMutation = useUpdateSemester();
  const updateSemesterStatusMutation = useUpdateSemesterStatus();

  useEffect(() => {
    if (semester) {
      setCode(semester.code || '');
      setSemesterName(semester.semesterName || '');
      setStartDate(formatDate(semester.semesterStartDate));
      setEndDate(formatDate(semester.semesterEndDate));
      setIsActive(semester.isActive || false);
    }
  }, [semester]);

  if (!isOpen || !semester) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!semesterName.trim()) {
      toast.error(tAdmin('requireName'));
      return;
    }
    if (!startDate || !endDate) {
      toast.error(tAdmin('requireDates'));
      return;
    }
    if (new Date(endDate) <= new Date(startDate)) {
      toast.error(tAdmin('invalidDates'));
      return;
    }

    try {
      const dataChanged = 
        code.trim() !== (semester.code || '') ||
        semesterName.trim() !== semester.semesterName ||
        startDate !== formatDate(semester.semesterStartDate) ||
        endDate !== formatDate(semester.semesterEndDate);

      if (dataChanged) {
        await updateSemesterMutation.mutateAsync({
          semesterId: semester.semesterId,
          data: {
            code: code.trim() || undefined,
            semesterName: semesterName.trim(),
            semesterStartDate: startDate,
            semesterEndDate: endDate,
          },
        });
      }

      if (isActive !== (semester.isActive || false)) {
        await updateSemesterStatusMutation.mutateAsync({
          semesterId: semester.semesterId,
          isActive,
        });
      }

      toast.success(tAdmin('success'));
      onClose();
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        tAdmin('error')
      );
    }
  };

  const isPending = updateSemesterMutation.isPending || updateSemesterStatusMutation.isPending;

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
              <h2 className="font-heading text-xl font-bold text-text-primary">{tAdmin('title')}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {tAdmin('code')}
                </label>
                <div className="relative">
                  <PiCode className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    value={code}
                    onChange={e => setCode(e.target.value.toUpperCase())}
                    placeholder={tAdmin('codePlaceholder')}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {tAdmin('name')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiBookOpen className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    required
                    value={semesterName}
                    onChange={e => setSemesterName(e.target.value)}
                    placeholder={tAdmin('namePlaceholder')}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {tAdmin('startDate')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiCalendar className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                    {tAdmin('endDate')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <PiCalendar className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={e => setEndDate(e.target.value)}
                      className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                    />
                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-3 p-4 bg-surface-input rounded-xl border border-surface-border">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={e => setIsActive(e.target.checked)}
                  id="isActive"
                  className="w-5 h-5 rounded border-surface-border text-accent focus:ring-accent"
                />
                <label htmlFor="isActive" className="text-sm font-medium text-text-primary cursor-pointer select-none">
                  {tAdmin('setActive')}
                </label>
              </div>
            </div>

            <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all"
              >
                {tAdmin('cancel')}
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {isPending ? (
                  <PiSpinner className="animate-spin" size={18} />
                ) : (
                  <PiFloppyDisk size={18} />
                )}
                {tAdmin('save')}
              </button>
            </div>
          </form>
          
        </div>
      </div>
    </>
  );
}
