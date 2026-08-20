'use client';

import { useState, useEffect } from 'react';
import { PiX, PiPencilSimple, PiFloppyDisk, PiBookOpen, PiCode, PiSpinner } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import { Subject } from '@/lib/types/api';
import toast from 'react-hot-toast';
import { useUpdateSubject } from '@/lib/api/hooks/academic';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  subject: Subject | null;
}

export default function EditSubjectModal({ isOpen, onClose, subject }: Props) {
  const t = useTranslations('Admin.EditSubjectModal');
  const tFields = useTranslations('Admin.AddSubjectModal');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credit, setCredit] = useState(3);

  const updateSubjectMutation = useUpdateSubject();

  useEffect(() => {
    if (subject) {
      setCode(subject.code || '');
      setName(subject.name || '');
      setCredit(subject.credit || 3);
    }
  }, [subject]);

  if (!isOpen || !subject) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      toast.error(t('errorSubjectCode'));
      return;
    }
    if (!name.trim()) {
      toast.error(t('errorSubjectName'));
      return;
    }

    try {
      await updateSubjectMutation.mutateAsync({
        subjectId: subject.subjectId,
        data: {
          code: code.trim().toUpperCase(),
          name: name.trim(),
          credit: Number(credit) || 3,
        },
      });
      toast.success(t('updateSuccess'));
      onClose();
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('updateError')
      );
    }
  };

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
                  {tFields('subjectCode')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiCode className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={e => setCode(e.target.value.toUpperCase())}
                    placeholder={tFields('subjectCodePlaceholder')}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {tFields('subjectName')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <PiBookOpen className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder={tFields('subjectNamePlaceholder')}
                    className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                  {tFields('credits')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="10"
                    required
                    value={credit}
                    onChange={e => setCredit(Number(e.target.value))}
                    placeholder="3"
                    className="w-full bg-surface-input border border-surface-border rounded-xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
                  />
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
                disabled={updateSubjectMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0 bg-accent hover:bg-accent-hover disabled:opacity-50"
              >
                {updateSubjectMutation.isPending ? (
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
