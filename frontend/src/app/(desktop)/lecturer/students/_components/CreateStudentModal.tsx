"use client";
import { useState } from 'react';
import { PiX, PiUploadSimple } from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useCreateStudentAccount } from '@/lib/api/hooks/studentAccounts';
import toast from 'react-hot-toast';
interface Props {
  isOpen: boolean;
  onClose: () => void;
  classes: { sectionId: string; label: string }[];
  defaultSectionId?: string;
  onOpenImportExcel?: () => void;
}

export default function CreateStudentModal({
  isOpen,
  onClose,
  classes,
  defaultSectionId,
  onOpenImportExcel,
}: Props) {
  const t = useTranslations('Lecturer.CreateStudentModal');
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [sectionId, setSectionId] = useState(defaultSectionId || classes[0]?.sectionId || "");


  const { mutateAsync: createStudent, isPending } = useCreateStudentAccount();

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!username || !fullName || !email || !sectionId) {
       toast.error(t('fillAllFields'));
       return;
    }
    try {
      const res = await createStudent({
         username,
         fullName,
         email,
         sectionId
      });
      if (res.temporaryPassword) {
         toast.success(
           `${t('studentPassword')}${res.temporaryPassword}`, 
           { duration: 10000 }
         );
      } else {
         toast.success(t('studentAccountCreated'));
      }
      setUsername("");
      setFullName("");
      setEmail("");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || t('errorOccurred'));
    }
  };

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div
          className="bg-surface-card rounded-2xl border border-surface-border w-full max-w-lg shadow-2xl animate-fade-in-up"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-surface-border">
            <h2 className="font-heading text-lg font-bold text-text-primary">
              {t('createAccountTitle')}
            </h2>
            <button onClick={onClose} disabled={isPending} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted trans-all disabled:opacity-50">
              <PiX size={20} />
            </button>
          </div>

          {/* Form */}
          <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto custom-scrollbar">
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">
                {t('studentId')}
              </label>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder={t('studentIdPlaceholder')}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">
                {t('fullName')}
              </label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder={t('fullNamePlaceholder')}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">{t('email')}</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={t('emailPlaceholder')}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">{t('classSection')}</label>
              <select
                value={sectionId}
                onChange={e => setSectionId(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all cursor-pointer"
              >
                {classes.map(c => (
                   <option key={c.sectionId} value={c.sectionId}>{c.label}</option>
                ))}
              </select>
            </div>

            {/* Import Excel */}
            <div className="border-t border-surface-border pt-5">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-3">
                {t('importExcel')}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenImportExcel?.();
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 border-dashed border-surface-border text-text-muted hover:text-amber-600 hover:border-amber-500/30 hover:bg-amber-500/5 trans-all cursor-pointer"
              >
                <PiUploadSimple size={18} />
                <span className="text-sm font-medium">
                  {t('uploadExcel')}
                </span>
              </button>
            </div>
          </div>

          {/* Footer */}
          <div className="flex gap-3 p-6 pt-0">
            <button
              onClick={onClose}
              disabled={isPending}
              className="flex-1 px-4 py-2.5 rounded-2xl border border-surface-border text-text-primary text-sm font-semibold hover:bg-surface-card-hover trans-all disabled:opacity-50"
            >
              {t('cancel')}
            </button>
            <button
              onClick={handleSubmit}
              disabled={isPending}
              className="flex-1 px-4 py-2.5 rounded-2xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)' }}
            >
              {isPending ? t('creatingAccount') : t('createAccount')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
