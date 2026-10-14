"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PiHouse, PiClock, PiChatTeardropDots, PiGear } from "react-icons/pi";
import { useTranslations } from "next-intl";

interface TabItem {
  labelKey: 'homeTab' | 'historyTab' | 'disputesTab' | 'settingsTab';
  icon: React.ElementType;
  href: string;
}

const tabs: TabItem[] = [
  { labelKey: "homeTab", icon: PiHouse, href: "/student/dashboard" },
  { labelKey: "historyTab", icon: PiClock, href: "/student/history" },
  { labelKey: "disputesTab", icon: PiChatTeardropDots, href: "/student/disputes" },
  { labelKey: "settingsTab", icon: PiGear, href: "/student/settings" },
];

export default function BottomTabBar() {
  const pathname = usePathname();
  const t = useTranslations("Common");

  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-50 bg-white border-t border-gray-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] safe-area-bottom">
      <div className="flex items-center justify-around h-16">
        {tabs.map((tab) => {
          const isActive = pathname?.startsWith(tab.href);
          const Icon = tab.icon;

          return (
            <Link
              key={tab.labelKey}
              href={tab.href}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors duration-200 ${
                isActive
                  ? "text-blue-600"
                  : "text-gray-400 hover:text-gray-600"
              }`}
            >
              <Icon className={`text-[22px] ${isActive ? "stroke-[2.5]" : "stroke-[1.8]"}`} />
              <span className={`text-[10px] font-medium ${isActive ? "font-semibold" : ""}`}>
                {t(tab.labelKey)}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

