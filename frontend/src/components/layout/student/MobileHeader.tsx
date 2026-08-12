"use client";

import { useRouter } from "next/navigation";
import { PiCaretLeft } from "react-icons/pi";

import { useLanguage } from "@/context/LanguageContext";
import { useLocale, useTranslations } from "next-intl";
interface MobileHeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
}

export default function MobileHeader({
  title,
  showBack = false,
  onBack,
}: MobileHeaderProps) {
  const router = useRouter();
  const { setLanguage } = useLanguage();
  const language = useLocale();
  const tStudent = useTranslations('Student');

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white shadow-sm">
      <div className="relative flex items-center justify-center h-14 px-4">
        {showBack && (
          <button
            onClick={handleBack}
            className="absolute left-3 flex items-center justify-center w-9 h-9 rounded-full hover:bg-gray-100 transition-colors duration-200"
            aria-label={tStudent('MobileHeader.back')}
          >
            <PiCaretLeft className="text-xl text-gray-700" />
          </button>
        )}
        <h1 className="text-base font-semibold text-gray-900 truncate max-w-[260px]">
          {title}
        </h1>
        {/* Language Toggle */}
        <button
          onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
          className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 hover:bg-gray-100 transition-colors overflow-hidden cursor-pointer shadow-sm"
          title={tStudent('MobileHeader.switchToEnglish')}
          aria-label={tStudent('MobileHeader.switchLanguage')}
        >
          <img
            src={language === 'vi' ? '/flag-vn.svg' : '/flag-uk.svg'}
            alt={language === 'vi' ? 'Tiếng Việt' : 'English'}
            className="h-4 w-6 object-cover rounded-sm shadow-sm"
          />
        </button>
      </div>
    </header>
  );
}
