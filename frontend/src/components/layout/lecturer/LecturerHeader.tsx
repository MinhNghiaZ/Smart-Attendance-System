"use client";
import { useState } from 'react';
import { PiList, PiMagnifyingGlass, PiSun, PiMoon, PiSignOut } from 'react-icons/pi';
import { useTheme } from '../admin/AdminLayoutWrapper';
import { useLanguage } from '@/context/LanguageContext';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';

interface HeaderProps {
  toggleSidebar: () => void;
  isSidebarOpen: boolean;
}

export default function LecturerHeader({ toggleSidebar }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  return (
    <header className="h-[72px] bg-surface-card border-b border-surface-border flex items-center justify-between px-5 lg:px-8 z-10 sticky top-0 trans-color">
      <div className="flex items-center gap-5">
        <button
          onClick={toggleSidebar}
          className="text-text-muted hover:text-teal-600 trans-color p-2.5 rounded-2xl hover:bg-teal-500/5 focus:outline-none"
        >
          <PiList size={22} />
        </button>

        {/* Search Bar */}
        <div className="relative hidden md:block">
          <div className="flex items-center bg-surface-input rounded-2xl px-5 py-2.5 w-72 lg:w-96 trans-all focus-within:bg-surface-card focus-within:ring-2 focus-within:ring-teal-500/30 focus-within:shadow-md border border-surface-border focus-within:border-teal-500/20">
            <PiMagnifyingGlass className="text-text-muted mr-3 flex-shrink-0" size={18} />
            <input
              type="text"
              placeholder={t("lecturerHeaderSearch")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-sm w-full text-text-primary placeholder-text-muted"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 lg:gap-4">
        {/* Language Toggle */}
        <button
          onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface-input border border-surface-border hover:bg-teal-500/5 hover:border-teal-500/20 trans-all overflow-hidden cursor-pointer"
          title={language === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
          aria-label="Đổi ngôn ngữ"
        >
          <img
            src={language === 'vi' ? '/flag-vn.svg' : '/flag-uk.svg'}
            alt={language === 'vi' ? 'Tiếng Việt' : 'English'}
            className="h-5 w-7 object-cover rounded shadow-sm"
          />
        </button>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-2xl trans-all hover:bg-teal-500/5 text-text-muted hover:text-teal-600 focus:outline-none"
          title={theme === 'light' ? t("adminHeaderSwitchDark") : t("adminHeaderSwitchLight")}
        >
          {theme === 'light' ? <PiMoon size={20} /> : <PiSun size={20} />}
        </button>

        <div className="w-px h-8 bg-surface-border hidden sm:block"></div>

        {/* Profile */}
        <div className="flex items-center gap-3 p-2 rounded-2xl">
          <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-md"
               style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
            LC
          </div>
          <div className="hidden sm:block text-left">
            <p className="text-sm font-semibold text-text-primary">{t('lecturerHeaderProfileName')}</p>
            <p className="text-xs text-text-muted font-medium">{t("lecturerHeaderProfileRole")}</p>
          </div>
        </div>

        {/* Logout Button */}
        <button
          onClick={() => setShowLogoutConfirm(true)}
          className="p-2.5 rounded-2xl trans-all bg-surface-input border border-surface-border text-text-muted hover:text-red-500 hover:bg-red-500/10 hover:border-red-500/20 focus:outline-none cursor-pointer"
          title={t("logout")}
          aria-label="Đăng xuất"
        >
          <PiSignOut size={20} />
        </button>
      </div>

      {/* Custom Logout Confirmation Modal */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4"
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
                {language === 'vi' ? 'Đăng xuất tài khoản' : 'Log Out of Account'}
              </h3>

              <p className="mt-2.5 text-[13.5px] font-medium text-text-secondary leading-relaxed px-1">
                {t('logoutConfirm')}
              </p>

              <div className="mt-6 flex w-full gap-3">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 py-3 px-4 rounded-xl bg-surface-input hover:bg-surface-card-hover active:scale-[0.98] transition-all text-text-primary text-[14px] font-bold text-center cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  onClick={() => {
                    setShowLogoutConfirm(false);
                    router.push('/login');
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 active:scale-[0.98] transition-all text-white text-[14px] font-bold text-center shadow-lg shadow-red-500/20 cursor-pointer"
                >
                  {t('logout')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
