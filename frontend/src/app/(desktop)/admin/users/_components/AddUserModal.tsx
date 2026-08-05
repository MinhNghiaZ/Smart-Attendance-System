"use client";
import { useState } from 'react';
import { PiX, PiUserPlus, PiFloppyDisk, PiUser, PiEnvelopeSimple, PiIdentificationBadge } from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations, useLocale } from 'next-intl';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddUserModal({ isOpen, onClose }: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();
  const [role, setRole] = useState<'student' | 'lecturer'>('student');

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] animate-fade-in" onClick={onClose} />
      
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
        <div className="bg-surface-card w-full max-w-[500px] rounded-3xl shadow-2xl border border-surface-border pointer-events-auto animate-zoom-in flex flex-col overflow-hidden max-h-[90vh]">
          
          <div className="px-6 py-5 flex items-center justify-between border-b border-surface-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <PiUserPlus size={20} className="text-accent" />
              </div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{language === 'vi' ? 'Thêm Người Dùng' : 'Add User'}</h2>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all">
              <PiX size={20} />
            </button>
          </div>

          <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
            <div>
              <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                {language === 'vi' ? 'Vai trò' : 'Role'}
              </label>
              <div className="flex gap-3">
                <button 
                  onClick={() => setRole('student')}
                  className={clsx("flex-1 py-2.5 rounded-xl text-sm font-semibold border trans-all", role === 'student' ? "bg-accent/10 border-accent/20 text-accent" : "border-surface-border text-text-secondary hover:bg-surface-input")}
                >
                  {t('student')}
                </button>
                <button 
                  onClick={() => setRole('lecturer')}
                  className={clsx("flex-1 py-2.5 rounded-xl text-sm font-semibold border trans-all", role === 'lecturer' ? "bg-accent/10 border-accent/20 text-accent" : "border-surface-border text-text-secondary hover:bg-surface-input")}
                >
                  {t('lecturer')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                {t('fullName')}
              </label>
              <div className="relative">
                <PiUser className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                <input type="text" placeholder={language === 'vi' ? 'Nhập họ và tên...' : 'Enter full name...'} className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                {role === 'lecturer' ? (language === 'vi' ? 'Mã Giảng Viên' : 'Lecturer ID') : (language === 'vi' ? 'Mã Sinh Viên' : 'Student ID')}
              </label>
              <div className="relative">
                <PiIdentificationBadge className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                <input type="text" placeholder={language === 'vi' ? 'Nhập mã số...' : 'Enter ID...'} className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
                Email
              </label>
              <div className="relative">
                <PiEnvelopeSimple className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                <input type="email" placeholder="email@hcmut.edu.vn" className="w-full bg-surface-input border border-surface-border rounded-xl pl-11 pr-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all" />
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-surface-input flex gap-3 justify-end border-t border-surface-border shrink-0">
            <button onClick={onClose} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card border border-transparent hover:border-surface-border trans-all">
              {t('cancel')}
            </button>
            <button className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 shadow-lg active:translate-y-0" style={{ background: "linear-gradient(135deg, #10b981, #059669)", boxShadow: "0 4px 15px rgba(16, 185, 129, 0.3)" }}>
              <PiFloppyDisk size={18} />
              {t('add')}
            </button>
          </div>
          
        </div>
      </div>
    </>
  );
}
