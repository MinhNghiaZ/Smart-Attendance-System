import React from 'react';
import AdminLayoutWrapper from '@/components/layout/admin/AdminLayoutWrapper';

export const metadata = {
  title: 'Admin Dashboard | Smart Attendance System',
  description: 'Quản trị hệ thống điểm danh thông minh',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminLayoutWrapper>{children}</AdminLayoutWrapper>;
}
