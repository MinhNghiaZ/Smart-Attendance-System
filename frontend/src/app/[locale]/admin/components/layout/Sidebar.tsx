'use client';

import { HiX } from 'react-icons/hi';
import SidebarLinks from './SidebarLinks';
import { cn } from '@/utils/cn';
import type { NavRoute } from '@/types/navigation';

interface SidebarProps {
  routes: NavRoute[];
  open: boolean;
  setOpen: (open: boolean) => void;
  variant?: string;
}

export default function Sidebar({ routes, open, setOpen }: SidebarProps) {
  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 xl:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={cn(
          'fixed !z-50 flex min-h-full w-[300px] flex-col bg-white pb-10 shadow-2xl shadow-white/5 transition-all duration-300',
          'dark:!bg-navy-800 dark:text-white',
          'xl:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Close button (mobile) */}
        <span
          className="absolute right-4 top-4 block cursor-pointer xl:hidden"
          onClick={() => setOpen(false)}
        >
          <HiX className="h-5 w-5 text-gray-600 dark:text-white" />
        </span>

        {/* Logo */}
        <div className="mx-[56px] mt-[50px] flex items-center">
          <div className="ml-1 mt-1 flex items-center gap-2 font-poppins text-[26px] font-bold uppercase text-navy-700 dark:text-white">
            <span className="h-8 w-8 rounded-lg bg-brand-500 flex items-center justify-center text-white text-sm">
              SA
            </span>
            <span>
              Smart<span className="font-medium text-brand-500"> ATT</span>
            </span>
          </div>
        </div>

        {/* Divider */}
        <div className="mb-7 mt-[58px] h-px bg-gray-200 dark:bg-white/20" />

        {/* Navigation Links */}
        <nav className="mb-auto flex-1 overflow-y-auto px-4 pt-1">
          <SidebarLinks routes={routes} onClose={() => setOpen(false)} />
        </nav>

        {/* Sidebar footer */}
        <div className="mx-6 mt-4">
          <div className="flex items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 px-4 py-4">
            <div className="text-sm text-white">
              <p className="font-bold">Smart Attendance</p>
              <p className="mt-1 text-xs opacity-80">v2.0 — EIU University</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
