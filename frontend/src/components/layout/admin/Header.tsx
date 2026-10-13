"use client";
import { useState } from 'react';
import { PiList, PiMagnifyingGlass, PiSun, PiMoon, PiSignOut } from 'react-icons/pi';
import { useTheme } from './AdminLayoutWrapper';
import { useLanguage } from '@/context/LanguageContext';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useCurrentUser, useLogout } from '@/lib/api/hooks/auth';

interface HeaderProps {
  toggleSidebar: () => void;
  isSidebarOpen: boolean;
}

export default function Header({ toggleSidebar }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { setLanguage } = useLanguage();
  const tAdmin = useTranslations('Admin');
  const tHeader = useTranslations('Admin.Header');
  const tCommon = useTranslations('Common');
  const language = useLocale();
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Helper variables for user rendering
  const displayName = user?.fullName || 'Admin System';
  const displayRole = user?.role === 'admin' ? tAdmin("adminHeaderProfileRole") : user?.role || 'Administrator';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <>
    <header className="h-[76px] bg-surface-card/90 backdrop-blur-md border-b border-surface-border flex items-center justify-between px-5 lg:px-8 z-50 sticky top-0 transition-colors duration-300">
      <div className="flex items-center gap-4 lg:gap-5">
        <button
          onClick={toggleSidebar}
          aria-label={tAdmin("adminSidebarTitle")}
          className="text-text-muted hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors p-2.5 rounded-[14px] hover:bg-emerald-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 cursor-pointer"
        >
          <PiList size={24} />
        </button>

        {/* Project Branding */}
        <div className="flex flex-col justify-center">
          <span className="font-heading font-extrabold text-base lg:text-lg text-text-primary tracking-tight leading-tight">
            {tCommon('projectName')}
          </span>
          <span className="text-[11px] font-semibold text-text-muted">
            {tCommon('projectInstitution')}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 lg:gap-5">
        {/* Language Toggle */}
        <button
          onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          className="flex h-[42px] w-[42px] items-center justify-center rounded-[14px] bg-surface-input hover:bg-emerald-500/10 transition-colors overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          title={language === 'vi' ? tHeader('switchToEnglish') : tHeader('switchToVietnamese')}
          aria-label={language === 'vi' ? tHeader('switchToEnglish') : tHeader('switchToVietnamese')}
        >
          <img
            src={language === 'vi' ? '/flag-vn.svg' : '/flag-uk.svg'}
            alt={language === 'vi' ? 'Tiếng Việt' : 'English'}
            className="h-5 w-[26px] object-cover rounded shadow-sm"
          />
        </button>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-[14px] transition-colors hover:bg-emerald-500/10 text-text-muted hover:text-emerald-600 dark:hover:text-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 cursor-pointer"
          title={theme === 'light' ? tAdmin("adminHeaderSwitchDark") : tAdmin("adminHeaderSwitchLight")}
          aria-label={theme === 'light' ? tAdmin("adminHeaderSwitchDark") : tAdmin("adminHeaderSwitchLight")}
        >
          {theme === 'light' ? <PiMoon size={22} /> : <PiSun size={22} />}
        </button>

        <div className="w-px h-8 bg-surface-border hidden sm:block mx-2"></div>

        {/* Profile */}
        <div className="flex items-center gap-3 p-1.5 rounded-[18px] hover:bg-surface-card-hover transition-colors cursor-pointer border border-transparent hover:border-surface-border">
          {user?.avatarUrl ? (
            <img src={user.avatarUrl} alt={displayName} className="w-10 h-10 rounded-[14px] object-cover shadow-[0_4px_10px_rgba(16,185,129,0.3)]" />
          ) : (
            <div className="w-10 h-10 rounded-[14px] flex items-center justify-center text-white font-extrabold shadow-[0_4px_10px_rgba(16,185,129,0.3)]"
                 style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}>
              {initial}
            </div>
          )}
          <div className="hidden sm:block text-left mr-2">
            <p className="text-[14px] font-extrabold text-text-primary leading-tight">{displayName}</p>
            <p className="text-[12px] text-text-muted font-medium">{displayRole}</p>
          </div>
        </div>

        {/* Logout Button */}
        <button
          onClick={() => setShowLogoutConfirm(true)}
          className="p-2.5 rounded-[14px] transition-all bg-rose-500/10 border border-rose-500/20 text-rose-500 hover:text-white hover:bg-rose-500 hover:shadow-[0_4px_12px_rgba(244,63,94,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 cursor-pointer"
          title={tCommon("logout")}
          aria-label={tCommon("logout")}
        >
          <PiSignOut size={22} />
        </button>
      </div>

      </header>

      {/* Custom Logout Confirmation Modal (Moved outside header to fix backdrop-blur containing block issue) */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4"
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
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-500 mb-4 border border-red-500/20 shadow-inner">
                <PiSignOut className="h-8 w-8" />
              </div>

              <h3 className="text-[18px] font-extrabold text-text-primary leading-tight">
                {tHeader('logoutOfAccount')}
              </h3>

              <p className="mt-2.5 text-[13.5px] font-medium text-text-secondary leading-relaxed px-1">
                {tCommon('logoutConfirm')}
              </p>

              <div className="mt-6 flex w-full gap-3">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  disabled={logoutMutation.isPending}
                  className="flex-1 py-3 px-4 rounded-xl bg-surface-input hover:bg-surface-card-hover active:scale-[0.98] transition-all text-text-primary text-[14px] font-bold text-center cursor-pointer disabled:opacity-50"
                >
                  {tCommon('cancel')}
                </button>
                <button
                  disabled={logoutMutation.isPending}
                  onClick={() => {
                    logoutMutation.mutate();
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 active:scale-[0.98] transition-all text-white text-[14px] font-bold text-center shadow-lg shadow-red-500/20 cursor-pointer disabled:opacity-50"
                >
                  {tCommon('logout')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
