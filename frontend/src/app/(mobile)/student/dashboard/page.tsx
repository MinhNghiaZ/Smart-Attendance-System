'use client';

import DashboardHeader from './_components/DashboardHeader';
import TimeStatusCard from './_components/TimeStatusCard';
import LocationGuide from './_components/LocationGuide';
import TodaySchedule from './_components/TodaySchedule';
import { MOCK_TODAY_SESSIONS } from './_utils';
import { useCurrentUser } from '@/lib/api/hooks/auth';

export default function StudentDashboardPage() {
  const { data: user } = useCurrentUser();

  // Chuyển đổi dữ liệu user từ API sang format của StudentUser component
  const studentUser = {
    full_name: user?.fullName || 'Sinh viên',
    student_code: user?.studentId || 'Chưa cập nhật',
    email: user?.email || '',
    avatar_initial: user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'S',
    avatarUrl: user?.avatarUrl,
  };

  return (
    <div className="min-h-dvh bg-surface-bg pb-24 text-text-primary transition-colors duration-200">
      {/* Header with gradient background */}
      <DashboardHeader user={studentUser as any} />

      {/* Floating time & status card (overlaps header) */}
      <TimeStatusCard />

      {/* Location Guide (Replaced Quick Actions) */}
      <LocationGuide />

      {/* Today's schedule */}
      <TodaySchedule sessions={MOCK_TODAY_SESSIONS} />
    </div>
  );
}
