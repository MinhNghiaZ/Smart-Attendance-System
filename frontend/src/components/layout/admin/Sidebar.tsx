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
  PiWifiHigh,
  PiClockCounterClockwise,
} from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';

interface SidebarProps {
  isOpen: boolean;
}

const navItems = [
  { nameKey: 'adminSidebarDashboard', href: '/admin/dashboard', icon: PiLayout },
  { nameKey: 'adminSidebarClasses', href: '/admin/classes', icon: PiGraduationCap },
  { nameKey: 'adminSidebarUsers', href: '/admin/users', icon: PiUsers },
  { nameKey: 'adminSidebarSubjects', href: '/admin/subjects', icon: PiBookOpen },
  { nameKey: 'adminSidebarRooms', href: '/admin/rooms', icon: PiMapPin },
  { nameKey: 'adminSidebarNetwork', href: '/admin/network', icon: PiWifiHigh },
  { nameKey: 'adminSidebarLogs', href: '/admin/logs', icon: PiClockCounterClockwise },
  { nameKey: 'adminSidebarSettings', href: '/admin/settings', icon: PiGear },
] as const;

export default function Sidebar({ isOpen }: SidebarProps) {
  const pathname = usePathname();
  const t = useTranslations('Admin');

  return (
    <aside
      className={clsx(
        "bg-surface-card h-screen flex-shrink-0 transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] flex flex-col z-20 relative border-r border-surface-border",
        "shadow-[4px_0_24px_rgba(0,0,0,0.02)]",
        isOpen ? "w-[260px]" : "w-[76px]"
      )}
    >
      {/* Logo Area */}
      <div className="h-[76px] flex items-center justify-center border-b border-surface-border">
        <div className="flex items-center gap-3 overflow-hidden px-4 w-full">
          <div className="w-[42px] h-[42px] flex-shrink-0 bg-emerald-500/10 border border-emerald-500/20 rounded-[14px] flex items-center justify-center font-extrabold text-xl text-emerald-600 dark:text-emerald-400 shadow-inner trans-all">
            S
          </div>
          <div className={clsx(
            "trans-all overflow-hidden whitespace-nowrap",
            isOpen ? "w-auto opacity-100 ml-1" : "w-0 opacity-0"
          )}>
            <span className="font-heading font-bold text-lg tracking-wider text-text-primary">SmartAttend</span>
            <p className="text-[10px] text-text-muted font-medium -mt-0.5">{t("adminHeaderProfileRole")}</p>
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
                    "flex items-center h-[52px] rounded-[16px] transition-all duration-300 ease-out group relative overflow-hidden mb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40",
                    isActive
                      ? "text-white shadow-[0_8px_20px_rgba(16,185,129,0.3)] bg-gradient-to-br from-emerald-500 to-emerald-700"
                      : "text-text-secondary hover:bg-surface-card-hover hover:text-emerald-600 dark:hover:text-emerald-400"
                  )}
                  title={!isOpen ? t(item.nameKey) : undefined}
                >
                  <div className="w-[52px] flex justify-center items-center flex-shrink-0">
                    <Icon size={22} className={clsx(
                      "transition-transform duration-300",
                      isActive ? "text-white" : "text-text-muted group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:scale-110"
                    )} />
                  </div>
                  <span className={clsx(
                    "trans-all whitespace-nowrap overflow-hidden font-bold text-[14px]",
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
      <div className="border-t border-surface-border py-6 px-3 flex items-center justify-center">
        <div className={clsx(
          "transition-all duration-300 flex justify-center items-center opacity-75 hover:opacity-100 trans-opacity",
          isOpen ? "h-10 w-full" : "h-8 w-8"
        )}>
          <img
            src="/Logo-DH-Quoc-Te-Mien-Dong-EIU.webp"
            alt="EIU Logo"
            loading="lazy"
            className="max-h-full max-w-full object-contain filter dark:brightness-150"
          />
        </div>
      </div>
    </aside>
  );
}
