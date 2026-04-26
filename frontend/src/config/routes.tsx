import React from 'react';
import {
  HiOutlineViewGrid,
  HiOutlineClipboardCheck,
  HiOutlineUserGroup,
  HiOutlineAcademicCap,
  HiOutlineBookOpen,
  HiOutlineChartBar,
  HiOutlineClock,
  HiOutlineUser,
  HiOutlineCalendar,
  HiOutlineQrcode,
} from 'react-icons/hi';
import type { NavRoute } from '@/types/navigation';

export const routes: NavRoute[] = [
  // ===== Admin Routes =====
  { name: 'nav.dashboard', path: 'dashboard', icon: React.createElement(HiOutlineClipboardCheck, { className: 'h-5 w-5' }), layout: '/admin', roles: ['admin'], group: 'main' },
  { name: 'nav.analytics', path: 'analytics', icon: React.createElement(HiOutlineChartBar, { className: 'h-5 w-5' }), layout: '/admin', roles: ['admin'], group: 'main' },
  { name: 'nav.history', path: 'history', icon: React.createElement(HiOutlineClock, { className: 'h-5 w-5' }), layout: '/admin', roles: ['admin'], group: 'main' },
  { name: 'nav.students', path: 'students', icon: React.createElement(HiOutlineUserGroup, { className: 'h-5 w-5' }), layout: '/admin', roles: ['admin'], group: 'manage' },
  { name: 'nav.teachers', path: 'teachers', icon: React.createElement(HiOutlineAcademicCap, { className: 'h-5 w-5' }), layout: '/admin', roles: ['admin'], group: 'manage' },

  // ===== Teacher Routes =====
  { name: 'nav.dashboard', path: 'dashboard', icon: React.createElement(HiOutlineViewGrid, { className: 'h-5 w-5' }), layout: '/teacher', roles: ['teacher'], group: 'main' },
  { name: 'nav.attendance', path: 'attendance', icon: React.createElement(HiOutlineClipboardCheck, { className: 'h-5 w-5' }), layout: '/teacher', roles: ['teacher'], group: 'main' },
  { name: 'nav.courses', path: 'courses', icon: React.createElement(HiOutlineBookOpen, { className: 'h-5 w-5' }), layout: '/teacher', roles: ['teacher'], group: 'main' },
  { name: 'nav.history', path: 'history', icon: React.createElement(HiOutlineClock, { className: 'h-5 w-5' }), layout: '/teacher', roles: ['teacher'], group: 'main' },
  { name: 'nav.profile', path: 'profile', icon: React.createElement(HiOutlineUser, { className: 'h-5 w-5' }), layout: '/teacher', roles: ['teacher'], group: 'system' },

  // ===== Student Routes =====
  { name: 'nav.dashboard', path: '', icon: React.createElement(HiOutlineViewGrid, { className: 'h-5 w-5' }), layout: '/student', roles: ['student'], group: 'main' },
  { name: 'nav.checkIn', path: 'check-in', icon: React.createElement(HiOutlineQrcode, { className: 'h-5 w-5' }), layout: '/student', roles: ['student'], group: 'main' },
  { name: 'nav.history', path: 'history', icon: React.createElement(HiOutlineClock, { className: 'h-5 w-5' }), layout: '/student', roles: ['student'], group: 'main' },
  { name: 'nav.schedule', path: 'schedule', icon: React.createElement(HiOutlineCalendar, { className: 'h-5 w-5' }), layout: '/student', roles: ['student'], group: 'main' },
  { name: 'nav.profile', path: 'profile', icon: React.createElement(HiOutlineUser, { className: 'h-5 w-5' }), layout: '/student', roles: ['student'], group: 'system' },
];

export function getRoutesByLayout(layout: string): NavRoute[] {
  return routes.filter((r) => r.layout === layout);
}

export function getRouteGroups(layout: string): Record<string, NavRoute[]> {
  const layoutRoutes = getRoutesByLayout(layout);
  return layoutRoutes.reduce(
    (groups, route) => {
      const group = route.group || 'other';
      if (!groups[group]) groups[group] = [];
      groups[group].push(route);
      return groups;
    },
    {} as Record<string, NavRoute[]>
  );
}
