"use client";
import React, { useState, useEffect } from 'react';
import LecturerSidebar from './LecturerSidebar';
import LecturerHeader from './LecturerHeader';
import { ThemeContext } from '../admin/AdminLayoutWrapper';

type Theme = 'light' | 'dark';

export default function LecturerLayoutWrapper({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [theme, setTheme] = useState<Theme>('light');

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
          <main className="flex-1 overflow-y-auto bg-surface-bg p-8 trans-color">
            <div className="w-full h-full">
              {children}
            </div>
          </main>
        </div>
      </div>
    </ThemeContext.Provider>
  );
}
