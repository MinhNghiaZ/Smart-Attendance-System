'use client';

import { FiAlignJustify, FiSearch } from 'react-icons/fi';
import { IoMdNotificationsOutline, IoMdMoon, IoMdSunny } from 'react-icons/io';
import { useTheme } from '@/contexts/ThemeContext';
import { usePathname, useRouter } from '@/i18n/routing';
import { useLocale } from 'next-intl';
import { cn } from '@/utils/cn';

interface NavbarProps {
  onOpenSidenav: () => void;
  brandText: string;
  secondary?: boolean;
}

export default function Navbar({
  onOpenSidenav,
  brandText,
  secondary,
}: NavbarProps) {
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();

  const toggleLanguage = () => {
    const nextLocale = locale === 'en' ? 'vi' : 'en';
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    <nav
      className={cn(
        'sticky top-4 z-30 flex flex-row flex-wrap items-center justify-between rounded-xl border border-gray-200 bg-white p-2 shadow-xl shadow-shadow-500',
        'dark:border-navy-700 dark:bg-[#0b14374d] dark:backdrop-blur-xl dark:shadow-none',
        secondary ? 'top-4' : 'top-4'
      )}
    >
      <div className="ml-[6px]">
        <div className="h-6 w-[224px] pt-1">
          <a
            className="text-sm font-normal text-gray-600 hover:underline dark:text-gray-400 dark:hover:text-white"
            href="#"
          >
            Pages
            <span className="mx-1 text-sm text-gray-600 hover:text-gray-600 dark:text-gray-400">
              {' / '}
            </span>
          </a>
          <span className="text-sm font-bold capitalize text-navy-700 dark:text-white">
            {brandText}
          </span>
        </div>
        <p className="shrink text-[33px] capitalize text-navy-700 dark:text-white">
          <span className="font-bold capitalize hover:text-navy-700 dark:hover:text-white">
            {brandText}
          </span>
        </p>
      </div>

      {/* Right side controls */}
      <div className="relative mt-[3px] flex h-[61px] w-auto max-w-[355px] flex-grow items-center justify-around gap-2 rounded-full bg-white px-2 py-2 shadow-xl shadow-shadow-500 dark:!bg-navy-800 dark:shadow-none md:flex-grow-0 md:gap-1 xl:gap-2">
        {/* Notifications */}
        <span className="flex cursor-pointer text-xl text-gray-600 dark:text-white xl:hidden">
          <FiAlignJustify className="h-5 w-5" onClick={onOpenSidenav} />
        </span>

        <span className="flex cursor-pointer text-xl text-gray-600 dark:text-white">
          <IoMdNotificationsOutline className="h-5 w-5" />
        </span>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="flex cursor-pointer text-xl text-gray-600 dark:text-white"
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
          className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-gray-600 hover:bg-gray-100 dark:text-white dark:hover:bg-navy-700 uppercase"
        >
          {locale === 'en' ? 'VI' : 'EN'}
        </button>

        {/* Avatar */}
        <div className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-white">
          A
        </div>
      </div>
    </nav>
  );
}
