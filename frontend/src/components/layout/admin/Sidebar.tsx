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
        "bg-surface-sidebar h-screen flex-shrink-0 trans-all flex flex-col z-20 relative border-r border-surface-border/10",
        "shadow-[4px_0_24px_rgba(0,0,0,0.08)]",
        isOpen ? "w-[260px]" : "w-[72px]"
      )}
    >
      {/* Logo Area */}
      <div className="h-[72px] flex items-center justify-center border-b border-white/5"
           style={{ background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' }}>
        <div className="flex items-center gap-2 overflow-hidden px-4 w-full">
          <div className="w-10 h-10 flex-shrink-0 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center font-bold text-xl text-white shadow-lg trans-all">
            S
          </div>
          <div className={clsx(
            "trans-all overflow-hidden whitespace-nowrap",
            isOpen ? "w-auto opacity-100 ml-1" : "w-0 opacity-0"
          )}>
            <span className="font-heading font-bold text-lg tracking-wider text-white">SmartAttend</span>
            <p className="text-[10px] text-white/70 font-medium -mt-0.5">Administration</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-5 custom-scrollbar">
        <div className={clsx("px-4 mb-4 trans-all", isOpen ? "opacity-100" : "opacity-0 h-0 overflow-hidden")}>
          <p className="text-[10px] uppercase tracking-[0.15em] text-text-sidebar font-semibold">{t("adminSidebarTitle")}</p>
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
                      ? "text-white shadow-lg"
                      : "text-text-sidebar hover:bg-surface-sidebar-hover hover:text-white"
                  )}
                  style={isActive ? { background: 'linear-gradient(135deg, #6366f1, #4f46e5)' } : undefined}
                  title={!isOpen ? t(item.nameKey) : undefined}
                >
                  <div className="w-[48px] flex justify-center items-center flex-shrink-0">
                    <Icon size={20} className={clsx(
                      "trans-all",
                      isActive ? "text-white" : "text-text-sidebar group-hover:text-white group-hover:scale-110"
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

      {/* Bottom Profile */}
      <div className={clsx(
        "border-t border-white/5 px-3 py-4 trans-all",
        isOpen ? "opacity-100" : "flex items-center justify-center"
      )}>
        <div className={clsx(
          "flex items-center gap-3 p-2 rounded-2xl hover:bg-surface-sidebar-hover trans-all cursor-pointer",
          !isOpen && "justify-center"
        )}>
          <div className="w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center text-white font-bold text-sm"
               style={{ background: 'linear-gradient(135deg, #06b6d4, #0891b2)' }}>
            AD
          </div>
          <div className={clsx("trans-all overflow-hidden", isOpen ? "w-auto opacity-100" : "w-0 opacity-0")}>
            <p className="text-sm font-semibold text-white/90 whitespace-nowrap">Admin System</p>
            <p className="text-[11px] text-text-sidebar whitespace-nowrap">admin@eiu.edu.vn</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
