"use client";
import { useState } from 'react';
import { PiList, PiMagnifyingGlass, PiSun, PiMoon, PiSignOut } from 'react-icons/pi';
import { useTheme } from './AdminLayoutWrapper';
import { useLanguage } from '@/context/LanguageContext';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ALL_CLASSES } from '@/app/(desktop)/admin/classes/_utils';
import { MOCK_USERS } from '@/app/(desktop)/admin/users/_utils';
import { useCurrentUser } from '@/lib/api/hooks/auth';

interface HeaderProps {
  toggleSidebar: () => void;
  isSidebarOpen: boolean;
}

export default function Header({ toggleSidebar }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { setLanguage } = useLanguage();
  const tAdmin = useTranslations('Admin');
  const tCommon = useTranslations('Common');
  const language = useLocale();
  const router = useRouter();
  const { data: user } = useCurrentUser();

  const [searchQuery, setSearchQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const getSearchResults = () => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    
    const matchedClasses = ALL_CLASSES.filter(c => 
      c.id.toLowerCase().includes(q) || 
      c.name.toLowerCase().includes(q)
    ).map(c => ({
      type: 'class' as const,
      id: c.id,
      name: c.name,
      code: c.id,
    }));

    const matchedUsers = MOCK_USERS.filter(u => 
      u.name.toLowerCase().includes(q) || 
      u.mssv.toLowerCase().includes(q) || 
      u.email.toLowerCase().includes(q)
    ).map(u => ({
      type: 'user' as const,
      id: u.id,
      name: u.name,
      mssv: u.mssv,
      email: u.email,
    }));

    return [...matchedClasses, ...matchedUsers].slice(0, 3);
  };

  const results = getSearchResults();

  // Helper variables for user rendering
  const displayName = user?.fullName || 'Admin System';
  const displayRole = user?.role === 'admin' ? tAdmin("adminHeaderProfileRole") : user?.role || 'Administrator';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <>
    <header className="h-[76px] bg-surface-card/90 backdrop-blur-md border-b border-surface-border flex items-center justify-between px-5 lg:px-8 z-50 sticky top-0 transition-colors duration-300">
      <div className="flex items-center gap-5">
        <button
          onClick={toggleSidebar}
          className="text-text-muted hover:text-emerald-600 transition-colors p-2.5 rounded-[14px] hover:bg-emerald-50 focus:outline-none"
        >
          <PiList size={24} />
        </button>

        {/* Search Bar */}
        <div className="relative hidden md:block">
          <div className="flex items-center bg-surface-input rounded-2xl px-5 py-3 w-72 lg:w-96 transition-all duration-300 focus-within:bg-surface-card focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:shadow-[0_4px_20px_rgba(0,0,0,0.05)] border border-surface-border focus-within:border-emerald-500/30">
            <PiMagnifyingGlass className="text-text-muted mr-3 flex-shrink-0" size={20} />
            <input
              type="text"
              placeholder={tAdmin("adminHeaderSearch")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              className="bg-transparent border-none outline-none text-[14px] font-medium w-full text-text-primary placeholder-text-muted"
            />
          </div>

          {/* Search Dropdown */}
          {showDropdown && searchQuery && (
            <>
              {/* Overlay to close dropdown on click outside */}
              <div 
                className="fixed inset-0 z-30" 
                onClick={() => setShowDropdown(false)} 
              />
              <div className="absolute top-[60px] left-0 w-full bg-surface-card border border-surface-border rounded-[20px] shadow-[0_10px_40px_rgba(0,0,0,0.08)] z-40 overflow-hidden py-3 animate-fade-in-up">
                {results.length === 0 ? (
                  <div className="px-5 py-4 text-[13px] text-text-muted font-medium text-center">
                    {language === 'vi' ? 'Không tìm thấy kết quả' : 'No results found'}
                  </div>
                ) : (
                  results.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setShowDropdown(false);
                        setSearchQuery('');
                        if (item.type === 'class') {
                          router.push(`/admin/classes/${item.code}`);
                        } else {
                          router.push(`/admin/users?select=${item.id}`);
                        }
                      }}
                      className="w-full text-left px-5 py-3 hover:bg-surface-card-hover flex flex-col cursor-pointer border-b border-surface-border/50 last:border-0 transition-colors"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[14px] font-bold text-text-primary">
                          {item.name}
                        </span>
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-600 tracking-wider">
                          {item.type === 'class' 
                            ? (language === 'vi' ? 'Lớp học' : 'Class') 
                            : (language === 'vi' ? 'Người dùng' : 'User')}
                        </span>
                      </div>
                      <span className="text-[12px] text-text-muted font-medium">
                        {item.type === 'class' ? item.code : `${item.mssv} • ${item.email}`}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 lg:gap-5">
        {/* Language Toggle */}
        <button
          onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          className="flex h-[42px] w-[42px] items-center justify-center rounded-[14px] bg-surface-input hover:bg-emerald-50 transition-colors overflow-hidden cursor-pointer"
          title={language === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
          aria-label="Đổi ngôn ngữ"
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
          className="p-2.5 rounded-[14px] transition-colors hover:bg-emerald-50 text-text-muted hover:text-emerald-600 focus:outline-none"
          title={theme === 'light' ? tAdmin("adminHeaderSwitchDark") : tAdmin("adminHeaderSwitchLight")}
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
          className="p-2.5 rounded-[14px] transition-all bg-rose-50 border border-rose-100 text-rose-500 hover:text-white hover:bg-rose-500 hover:shadow-[0_4px_12px_rgba(244,63,94,0.3)] focus:outline-none cursor-pointer"
          title={tCommon("logout")}
          aria-label="Đăng xuất"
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
                {language === 'vi' ? 'Đăng xuất tài khoản' : 'Log Out of Account'}
              </h3>

              <p className="mt-2.5 text-[13.5px] font-medium text-text-secondary leading-relaxed px-1">
                {tCommon('logoutConfirm')}
              </p>

              <div className="mt-6 flex w-full gap-3">
                <button
                  onClick={() => setShowLogoutConfirm(false)}
                  className="flex-1 py-3 px-4 rounded-xl bg-surface-input hover:bg-surface-card-hover active:scale-[0.98] transition-all text-text-primary text-[14px] font-bold text-center cursor-pointer"
                >
                  {tCommon('cancel')}
                </button>
                <button
                  onClick={() => {
                    setShowLogoutConfirm(false);
                    router.push('/login');
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 active:scale-[0.98] transition-all text-white text-[14px] font-bold text-center shadow-lg shadow-red-500/20 cursor-pointer"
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
