'use client';

import { useTheme } from '@/contexts/ThemeContext';
import { usePathname, useRouter } from '@/i18n/routing';
import { useLocale } from 'next-intl';
import { IoMdMoon, IoMdSunny } from 'react-icons/io';

export default function GlobalControls() {
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();

  const toggleLanguage = () => {
    const nextLocale = locale === 'en' ? 'vi' : 'en';
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    <div className="flex items-center gap-3">
      {/* Theme toggle */}
      <button
        onClick={toggleTheme}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm transition-all hover:bg-gray-50 hover:shadow-md dark:bg-navy-800 dark:hover:bg-navy-700"
        aria-label="Toggle theme"
      >
        {theme === 'dark' ? (
          <IoMdSunny className="h-5 w-5 text-yellow-400" />
        ) : (
          <IoMdMoon className="h-5 w-5 text-gray-600" />
        )}
      </button>

      {/* Language toggle */}
      <button
        onClick={toggleLanguage}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-bold text-gray-600 shadow-sm transition-all hover:bg-gray-50 hover:shadow-md dark:bg-navy-800 dark:text-white dark:hover:bg-navy-700 uppercase"
        aria-label="Toggle language"
      >
        {locale === 'en' ? 'VI' : 'EN'}
      </button>
    </div>
  );
}
