'use client';

import { usePathname } from 'next/navigation';
import { Link } from '@/i18n/routing';
import { useTranslations } from 'next-intl';
import { cn } from '@/utils/cn';
import type { NavRoute } from '@/types/navigation';

const groupLabels: Record<string, { vi: string; en: string }> = {
  main: { vi: 'CHÍNH', en: 'MAIN' },
  manage: { vi: 'QUẢN LÝ', en: 'MANAGEMENT' },
  system: { vi: 'HỆ THỐNG', en: 'SYSTEM' },
};

interface SidebarLinksProps {
  routes: NavRoute[];
  onClose?: () => void;
}

export default function SidebarLinks({ routes, onClose }: SidebarLinksProps) {
  const pathname = usePathname();
  const t = useTranslations();

  // Group routes by group key
  const groups = routes.reduce(
    (acc, route) => {
      const group = route.group || 'other';
      if (!acc[group]) acc[group] = [];
      acc[group].push(route);
      return acc;
    },
    {} as Record<string, NavRoute[]>
  );

  const isActiveRoute = (route: NavRoute) => {
    const fullPath = `${route.layout}/${route.path}`;
    return pathname.includes(fullPath);
  };

  return (
    <ul className="space-y-1">
      {Object.entries(groups).map(([groupKey, groupRoutes]) => (
        <li key={groupKey}>
          {/* Group label */}
          {groupLabels[groupKey] && (
            <p className="mb-2 mt-4 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {groupLabels[groupKey].vi}
            </p>
          )}

          {/* Group items */}
          <ul className="space-y-0.5">
            {groupRoutes.map((route) => {
              const active = isActiveRoute(route);
              const href = `${route.layout}/${route.path}` as `/${string}`;

              return (
                <li key={`${route.layout}-${route.path}`}>
                  <Link
                    href={href}
                    onClick={onClose}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200',
                      active
                        ? 'bg-brand-500/10 text-brand-500 dark:bg-brand-500/20 dark:text-white'
                        : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-navy-700'
                    )}
                  >
                    {/* Active indicator */}
                    <span
                      className={cn(
                        'absolute left-0 h-9 w-1 rounded-r-lg transition-all',
                        active
                          ? 'bg-brand-500'
                          : 'bg-transparent'
                      )}
                    />

                    {/* Icon */}
                    <span
                      className={cn(
                        active
                          ? 'text-brand-500 dark:text-white'
                          : 'text-gray-600 dark:text-gray-400'
                      )}
                    >
                      {route.icon}
                    </span>

                    {/* Label */}
                    <span>{t(route.name)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}
