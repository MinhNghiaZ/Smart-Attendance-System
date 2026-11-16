"use client";

import DashboardHeader from './_components/DashboardHeader';
import TimeStatusCard from './_components/TimeStatusCard';
import LocationGuide from './_components/LocationGuide';
import TodaySchedule from './_components/TodaySchedule';
import AtRiskCourses from './_components/AtRiskCourses';
import { useCurrentUser } from '@/lib/api/hooks/auth';
import { useTodaySessions } from './_hooks';
import { useStudentStats } from '@/lib/api/hooks/dashboard';

import { useTranslations } from 'next-intl';

export default function StudentDashboardPage() {
  const t = useTranslations('Common');
  const { data: user } = useCurrentUser();
  const { data: sessions = [] } = useTodaySessions();
  const { data: stats } = useStudentStats();

  const studentUser = {
    full_name: user?.fullName || t('student'),
    student_code: user?.studentId || t('notUpdated'),
    email: user?.email || '',
    avatar_initial: user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'S',
    avatarUrl: user?.avatarUrl,
  };

  return (
    <div className="min-h-dvh bg-surface-bg pb-24 text-text-primary transition-colors duration-200">
      {/* Header with gradient background */}
      <DashboardHeader user={studentUser as any} />

      {/* Floating time & status card (overlaps header) */}
      <TimeStatusCard sessions={sessions} />

      {/* At Risk Courses Warnings */}
      <AtRiskCourses courses={stats?.atRiskCourses || []} />

      {/* Location Guide (Quick Guide Modal Trigger) */}
      <LocationGuide />

      {/* Today's schedule */}
      <TodaySchedule sessions={sessions} />
    </div>
  );
}
