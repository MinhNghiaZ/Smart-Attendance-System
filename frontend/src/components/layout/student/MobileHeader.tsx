"use client";

import { useRouter } from "next/navigation";
import { LuChevronLeft } from "react-icons/lu";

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
            aria-label="Quay lại"
          >
            <LuChevronLeft className="text-xl text-gray-700" />
          </button>
        )}
        <h1 className="text-base font-semibold text-gray-900 truncate max-w-[260px]">
          {title}
        </h1>
      </div>
    </header>
  );
}
