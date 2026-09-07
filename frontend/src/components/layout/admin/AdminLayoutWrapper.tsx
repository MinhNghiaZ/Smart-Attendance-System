"use client";
import React, { useState, createContext, useContext, useEffect } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import { useCurrentUser } from '@/lib/api/hooks/auth';
import { useRouter } from 'next/navigation';
import { PiSpinner } from 'react-icons/pi';
import { ApiError } from '@/lib/errors';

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

export default function AdminLayoutWrapper({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [theme, setTheme] = useState<Theme>('light');
  
  const router = useRouter();
  const { data: user, isError, isLoading, error } = useCurrentUser();

  useEffect(() => {
    // Chỉ redirect khi lỗi là 401 auth thực sự (token không hợp lệ / bị thu hồi).
    // KHÔNG redirect khi mạng lag, timeout, hay server lỗi tạm thời.
    if (isError && error instanceof ApiError && error.statusCode === 401) {
      router.push('/login');
    } else if (user && user.role !== 'admin') {
      router.push('/login');
    }
  }, [isError, error, user, router]);

  useEffect(() => {
    const saved = localStorage.getItem('sas-theme') as Theme | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setTheme(saved);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('sas-theme', next);
  };

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  if (isError || (user && user.role !== 'admin')) return null;

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <div data-theme={theme} className="flex h-screen overflow-hidden bg-surface-bg trans-color">
        <Sidebar isOpen={isSidebarOpen} />
        <div className="flex-1 flex flex-col h-screen overflow-hidden trans-all">
          <Header toggleSidebar={toggleSidebar} isSidebarOpen={isSidebarOpen} />
          <main className="flex-1 overflow-y-auto bg-surface-bg p-8 trans-color">
            <div className="w-full h-full">
              {isLoading ? (
                <div className="flex h-full min-h-[400px] items-center justify-center">
                  <PiSpinner className="animate-spin text-4xl text-primary" />
                </div>
              ) : (
                children
              )}
            </div>
          </main>
        </div>
      </div>
    </ThemeContext.Provider>
  );
}
