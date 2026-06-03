'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export type Language = 'vi' | 'en';

export const translations = {
  vi: {
    hello: "Xin chào,",
    today: "Hôm nay",
    notCheckedIn: "Chưa điểm danh",
    checkedIn: "Đã điểm danh",
    quickActions: "Thao tác nhanh",
    checkin: "Điểm danh",
    checkinDesc: "Xác thực khuôn mặt và vị trí",
    history: "Lịch sử",
    historyDesc: "Xem lịch sử điểm danh",
    myLocation: "Vị trí của tôi",
    myLocationDesc: "Xem vị trí hiện tại trên bản đồ",
    notifications: "Thông báo",
    notificationsDesc: "Xem thông báo từ hệ thống",
    todaySchedule: "Lịch học hôm nay",
    sessionsCount: "buổi học",
    logoutConfirm: "Bạn có chắc chắn muốn đăng xuất?",
    logout: "Đăng xuất",
    cancel: "Hủy",
    day_0: "Chủ Nhật",
    day_1: "Thứ Hai",
    day_2: "Thứ Ba",
    day_3: "Thứ Tư",
    day_4: "Thứ Năm",
    day_5: "Thứ Sáu",
    day_6: "Thứ Bảy",
    status_present: "Có mặt",
    status_late: "Đi trễ",
    status_absent: "Vắng mặt",
    status_pending: "Chưa điểm danh",
    homeTab: "Trang chủ",
    historyTab: "Lịch sử",
  },
  en: {
    hello: "Hello,",
    today: "Today",
    notCheckedIn: "Not checked in",
    checkedIn: "Checked in",
    quickActions: "Quick Actions",
    checkin: "Check-in",
    checkinDesc: "Verify face and location",
    history: "History",
    historyDesc: "View attendance history",
    myLocation: "My Location",
    myLocationDesc: "View current location on map",
    notifications: "Notifications",
    notificationsDesc: "View system notifications",
    todaySchedule: "Today's Schedule",
    sessionsCount: "sessions",
    logoutConfirm: "Are you sure you want to log out?",
    logout: "Log out",
    cancel: "Cancel",
    day_0: "Sunday",
    day_1: "Monday",
    day_2: "Tuesday",
    day_3: "Wednesday",
    day_4: "Thursday",
    day_5: "Friday",
    day_6: "Saturday",
    status_present: "Present",
    status_late: "Late",
    status_absent: "Absent",
    status_pending: "Pending",
    homeTab: "Home",
    historyTab: "History",
  }
};

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: keyof typeof translations['vi']) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('vi');

  useEffect(() => {
    const savedLang = localStorage.getItem('app_lang') as Language;
    if (savedLang === 'vi' || savedLang === 'en') {
      setLanguageState(savedLang);
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('app_lang', lang);
  };

  const t = (key: keyof typeof translations['vi']): string => {
    return translations[language][key] || translations['vi'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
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
