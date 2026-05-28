'use client';

import { LuLogOut } from 'react-icons/lu';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/context/LanguageContext';
import type { StudentUser } from '../_types';

interface DashboardHeaderProps {
  user: StudentUser;
}

export default function DashboardHeader({ user }: DashboardHeaderProps) {
  const router = useRouter();
  const { language, setLanguage, t } = useLanguage();

  const handleLogout = () => {
    if (window.confirm(t('logoutConfirm'))) {
      router.push('/login');
    }
  };

  return (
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
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm shrink-0">
            <span className="text-lg font-bold text-white">
              {user.avatar_initial}
            </span>
          </div>
          <div className="text-left">
            <p className="text-[12px] text-blue-100/80">{t('hello')}</p>
            <h2 className="text-[17px] font-bold text-white leading-tight">
              {user.full_name}
            </h2>
            <div className="flex flex-col gap-0.5 mt-1.5 text-[11.5px] text-blue-100/90 font-medium">
              <span>MSSV: {user.student_code}</span>
              <span className="opacity-95">{user.email}</span>
            </div>
          </div>
        </div>

        {/* Right: Actions (Language Switch & Logout) */}
        <div className="flex items-center gap-2">
          {/* Language toggle flag button */}
          <button
            onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25 overflow-hidden"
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
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25"
            title={t('logout')}
            aria-label="Đăng xuất"
          >
            <LuLogOut className="h-5 w-5 text-white" />
          </button>
        </div>
      </div>
    </motion.header>
  );
}

