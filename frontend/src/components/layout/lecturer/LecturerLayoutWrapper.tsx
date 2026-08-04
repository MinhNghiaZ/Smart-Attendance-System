"use client";
import React, { useState, useEffect } from 'react';
import LecturerSidebar from './LecturerSidebar';
import LecturerHeader from './LecturerHeader';
import { usePathname } from 'next/navigation';
import { useTheme } from '../admin/AdminLayoutWrapper';
import { ThemeContext } from '../admin/AdminLayoutWrapper';
import AutoFitWrapper from '../AutoFitWrapper';

type Theme = 'light' | 'dark';

// Only Dashboard uses AutoFitWrapper
const AUTOFIT_PATHS = ['/lecturer/dashboard'];
// Pages that handle their own internal scroll
const NATIVE_SCROLL_PATHS = [
  '/lecturer/classes',
  '/lecturer/students',
  '/lecturer/disputes',
  '/lecturer/settings'
];

export default function LecturerLayoutWrapper({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [theme, setTheme] = useState<Theme>('light');
  const pathname = usePathname();

  const useAutoFit = AUTOFIT_PATHS.some(p => pathname === p || pathname === p + '/');
  const useNativeScroll = NATIVE_SCROLL_PATHS.some(p => pathname.startsWith(p));

  useEffect(() => {
    const saved = localStorage.getItem('sas-theme') as Theme | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setTheme(saved);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('sas-theme', next);
  };

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <div data-theme={theme} className="flex h-screen overflow-hidden bg-surface-bg trans-color">
        <LecturerSidebar isOpen={isSidebarOpen} />
        <div className="flex-1 flex flex-col h-screen overflow-hidden trans-all">
          <LecturerHeader toggleSidebar={toggleSidebar} isSidebarOpen={isSidebarOpen} />
          <main className={`flex-1 overflow-hidden bg-surface-bg p-4 md:p-6 lg:p-8 trans-color ${!useAutoFit && !useNativeScroll ? 'overflow-y-auto custom-scrollbar' : ''}`}>
            {useAutoFit ? (
              <AutoFitWrapper>
                {children}
              </AutoFitWrapper>
            ) : (
              children
            )}
          </main>
        </div>
      </div>
    </ThemeContext.Provider>
  );
}
