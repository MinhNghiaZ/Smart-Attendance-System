'use client';

import { useState } from 'react';
import { PiSignOut } from 'react-icons/pi';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { useLanguage } from '@/context/LanguageContext';
import { useLogout } from '@/lib/api/hooks/auth';
import type { StudentUser } from '../_types';

interface DashboardHeaderProps {
  user: StudentUser;
}

export default function DashboardHeader({ user }: DashboardHeaderProps) {
  const router = useRouter();
  const { setLanguage } = useLanguage();
  const t = useTranslations('Common');
  const tStudent = useTranslations('Student');
  const language = useLocale();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const logoutMutation = useLogout();

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  return (
    <>
      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="relative px-5 pt-12 pb-20"
        style={{
          background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
          borderRadius: '0 0 1.5rem 1.5rem',
        }}
      >
        <div className="flex items-center justify-between">
          {/* Left: Avatar + Greeting */}
          <div className="flex items-start gap-4">
            {/* Avatar with subtle glow */}
            <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white/10 backdrop-blur-md shadow-[0_0_15px_rgba(255,255,255,0.1)] border border-white/20 shrink-0">
              <span className="text-xl font-extrabold text-white">
                {user.avatar_initial}
              </span>
              {/* Online indicator dot */}
              <div className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-green-400 border-2 border-[#1e40af]" />
            </div>
            
            {/* Info */}
            <div className="text-left pt-0.5">
              <p className="text-[11px] font-medium text-blue-100/70 tracking-wider uppercase mb-0.5">{t('hello')}</p>
              <h2 className="text-lg font-bold text-white leading-none mb-2.5 tracking-tight">
                {user.full_name}
              </h2>
              
              <div className="flex flex-col gap-2">
                {/* ID Tag */}
                <div className="inline-flex items-center gap-1.5 self-start rounded-lg bg-black/15 backdrop-blur-md border border-white/10 px-2 py-1 shadow-sm">
                  <span className="bg-white/20 rounded text-[9px] font-bold px-1.5 py-0.5 text-white/90 uppercase tracking-widest">
                    ID
                  </span>
                  <span className="text-[12px] font-semibold text-white tracking-wide pr-1">
                    {user.student_code}
                  </span>
                </div>
                
                {/* Email Tag */}
                <div className="flex items-center gap-1.5 opacity-90 text-[12px] text-blue-50 font-medium">
                  <svg className="w-3.5 h-3.5 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  <span className="truncate max-w-[180px]">{user.email}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Actions (Language Switch & Logout) */}
          <div className="flex items-center gap-2">
            {/* Language toggle flag button */}
            <button
              onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25 overflow-hidden cursor-pointer"
              title={language === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
              aria-label="Đổi ngôn ngữ"
            >
              <img
                src={language === 'vi' ? '/flag-vn.svg' : '/flag-uk.svg'}
                alt={language === 'vi' ? 'Tiếng Việt' : 'English'}
                className="h-5 w-7 object-cover rounded shadow-sm"
              />
            </button>

            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25 cursor-pointer"
              title={t('logout')}
              aria-label="Đăng xuất"
            >
              <PiSignOut className="h-5 w-5 text-white" />
            </button>
          </div>
        </div>
      </motion.header>

      {/* Custom Logout Confirmation Modal */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-4"
            onClick={() => setShowLogoutConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-card rounded-2xl p-6 w-full max-w-[340px] shadow-2xl flex flex-col items-center text-center border border-surface-border trans-color"
            >
              {/* Logout Icon with styled container */}
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-sp-absent/10 text-sp-absent mb-4 border border-sp-absent/20 shadow-inner">
                <PiSignOut className="h-8 w-8" />
              </div>

              {/* Title */}
              <h3 className="text-[18px] font-extrabold text-text-primary leading-tight">
                {tStudent('DashboardHeader.logoutTitle')}
              </h3>

              {/* Confirm Message */}
              <p className="mt-2.5 text-[13.5px] font-medium text-text-secondary leading-relaxed px-1">
                {t('logoutConfirm')}
              </p>

              {/* Buttons */}
              <div className="mt-6 flex w-full gap-3">
                {/* Cancel button */}
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  disabled={logoutMutation.isPending}
                  className="flex-1 py-3 px-4 rounded-xl bg-surface-input hover:bg-surface-card-hover active:scale-[0.98] transition-all text-text-primary text-[14px] font-bold text-center cursor-pointer disabled:opacity-50"
                >
                  {t('cancel')}
                </button>

                {/* Logout button */}
                <button
                  disabled={logoutMutation.isPending}
                  onClick={() => {
                    logoutMutation.mutate();
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 active:scale-[0.98] transition-all text-white text-[14px] font-bold text-center shadow-lg shadow-red-500/20 cursor-pointer disabled:opacity-50"
                >
                  {t('logout')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

