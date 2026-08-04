"use client";
import React, { useState, createContext, useContext, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import Header from './Header';
import AutoFitWrapper from '../AutoFitWrapper';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  toggleTheme: () => {},
});

export const useTheme = () => useContext(ThemeContext);

// Only Dashboard uses AutoFitWrapper
const AUTOFIT_PATHS = ['/admin/dashboard'];
// Pages that handle their own internal scroll (Sticky headers, flex-1 tables)
const NATIVE_SCROLL_PATHS = [
  '/admin/users', 
  '/admin/classes',
  '/admin/subjects',
  '/admin/rooms'
];

export default function AdminLayoutWrapper({ children }: { children: React.ReactNode }) {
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
        <Sidebar isOpen={isSidebarOpen} />
        <div className="flex-1 flex flex-col h-screen overflow-hidden trans-all">
          <Header toggleSidebar={toggleSidebar} isSidebarOpen={isSidebarOpen} />
          <main className="flex-1 overflow-hidden bg-surface-bg p-4 md:p-6 lg:p-8 trans-color">
            {useAutoFit ? (
              <AutoFitWrapper>
                {children}
              </AutoFitWrapper>
            ) : useNativeScroll ? (
              <div className="w-full h-full flex flex-col overflow-hidden">
                {children}
              </div>
            ) : (
              <div className="w-full h-full overflow-y-auto custom-scrollbar">
                {children}
              </div>
            )}
          </main>
        </div>
      </div>
    </ThemeContext.Provider>
  );
}
