"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  PiLayout,
  PiGraduationCap,
  PiUsers,
  PiBookOpen,
  PiMapPin,
  PiGear,
} from 'react-icons/pi';
import clsx from 'clsx';
import { useLanguage } from '@/context/LanguageContext';

interface SidebarProps {
  isOpen: boolean;
}

const navItems = [
  { nameKey: 'adminSidebarDashboard', href: '/admin/dashboard', icon: PiLayout },
  { nameKey: 'adminSidebarClasses', href: '/admin/classes', icon: PiGraduationCap },
  { nameKey: 'adminSidebarUsers', href: '/admin/users', icon: PiUsers },
  { nameKey: 'adminSidebarSubjects', href: '/admin/subjects', icon: PiBookOpen },
  { nameKey: 'adminSidebarRooms', href: '/admin/rooms', icon: PiMapPin },
  { nameKey: 'adminSidebarSettings', href: '/admin/settings', icon: PiGear },
] as const;

export default function Sidebar({ isOpen }: SidebarProps) {
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <aside
      className={clsx(
        "bg-surface-card h-screen flex-shrink-0 trans-all flex flex-col z-20 relative border-r border-surface-border",
        "shadow-[4px_0_24px_rgba(0,0,0,0.02)]",
        isOpen ? "w-[260px]" : "w-[72px]"
      )}
    >
      {/* Logo Area */}
      <div className="h-[72px] flex items-center justify-center border-b border-surface-border">
        <div className="flex items-center gap-2 overflow-hidden px-4 w-full">
          <div className="w-10 h-10 flex-shrink-0 bg-accent/10 rounded-2xl flex items-center justify-center font-bold text-xl text-accent shadow-sm trans-all">
            S
          </div>
          <div className={clsx(
            "trans-all overflow-hidden whitespace-nowrap",
            isOpen ? "w-auto opacity-100 ml-1" : "w-0 opacity-0"
          )}>
            <span className="font-heading font-bold text-lg tracking-wider text-text-primary">SmartAttend</span>
            <p className="text-[10px] text-text-muted font-medium -mt-0.5">Administration</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-5 custom-scrollbar">
        <div className={clsx("px-4 mb-4 trans-all", isOpen ? "opacity-100" : "opacity-0 h-0 overflow-hidden")}>
          <p className="text-[10px] uppercase tracking-[0.15em] text-text-muted font-semibold">{t("adminSidebarTitle")}</p>
        </div>
        <ul className="space-y-1 px-3">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <li key={item.nameKey}>
                <Link
                  href={item.href}
                  className={clsx(
                    "flex items-center h-12 rounded-2xl trans-all group relative overflow-hidden",
                    isActive
                      ? "text-white shadow-md"
                      : "text-text-secondary hover:bg-surface-bg hover:text-accent"
                  )}
                  style={isActive ? { background: 'linear-gradient(135deg, #6366f1, #4f46e5)' } : undefined}
                  title={!isOpen ? t(item.nameKey) : undefined}
                >
                  <div className="w-[48px] flex justify-center items-center flex-shrink-0">
                    <Icon size={20} className={clsx(
                      "trans-all",
                      isActive ? "text-white" : "text-text-secondary group-hover:text-accent group-hover:scale-110"
                    )} />
                  </div>
                  <span className={clsx(
                    "trans-all whitespace-nowrap overflow-hidden font-medium text-[13px]",
                    isOpen ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-4 w-0"
                  )}>
                    {t(item.nameKey)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Bottom Logo */}
      <div className="border-t border-surface-border py-4 px-3 flex items-center justify-center">
        <div className={clsx(
          "transition-all duration-300 flex justify-center items-center",
          isOpen ? "h-16 w-full" : "h-10 w-10"
        )}>
          <img
            src="/Logo-DH-Quoc-Te-Mien-Dong-EIU.webp"
            alt="EIU Logo"
            className="max-h-full max-w-full object-contain"
          />
        </div>
      </div>
    </aside>
  );
}
