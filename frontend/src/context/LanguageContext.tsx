'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { resolveLocale } from '@/i18n/locale';
import { useRouter } from 'next/navigation';

export type Language = 'vi' | 'en';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('vi');
  const router = useRouter();

  useEffect(() => {
    const match = document.cookie.match(new RegExp('(^| )NEXT_LOCALE=([^;]+)'));
    const cookieLang = match?.[2];
    const savedLang = localStorage.getItem('app_lang');
    
    const initialLang = resolveLocale(cookieLang ?? savedLang);
    if (initialLang !== 'vi') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLanguageState(initialLang);
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('app_lang', lang);
    document.cookie = `NEXT_LOCALE=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    if (typeof window !== 'undefined') {
      window.location.reload();
    } else {
      router.refresh();
    }
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
