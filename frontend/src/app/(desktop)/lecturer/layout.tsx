import React from 'react';
import LecturerLayoutWrapper from '@/components/layout/lecturer/LecturerLayoutWrapper';

export const metadata = {
  title: 'Lecturer Dashboard | Smart Attendance System',
  description: 'Quản lý lớp học và điểm danh cho giảng viên',
};

export default function LecturerLayout({ children }: { children: React.ReactNode }) {
  return <LecturerLayoutWrapper>{children}</LecturerLayoutWrapper>;
}
