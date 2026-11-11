"use client";

import { useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import DashboardHeader from './_components/DashboardHeader';
import TimeStatusCard from './_components/TimeStatusCard';
import LocationPermissionCard, {
  type PermissionStatusType,
  type LocationPermissionCardHandle,
} from './_components/LocationPermissionCard';
import LocationGuide from './_components/LocationGuide';
import TodaySchedule from './_components/TodaySchedule';
import AtRiskCourses from './_components/AtRiskCourses';
import { useCurrentUser } from '@/lib/api/hooks/auth';
import { useTodaySessions } from './_hooks';
import { useStudentStats } from '@/lib/api/hooks/dashboard';

import { useTranslations } from 'next-intl';

export default function StudentDashboardPage() {
  const router = useRouter();
  const t = useTranslations('Common');
  const { data: user } = useCurrentUser();
  const { data: sessions = [] } = useTodaySessions();
  const { data: stats } = useStudentStats();

  const locationCardRef = useRef<LocationPermissionCardHandle>(null);
  const [locationPermission, setLocationPermission] =
    useState<PermissionStatusType>('unknown');

  const handleRequireLocationPermission = useCallback(
    (sessionId: string) => {
      locationCardRef.current?.requestPermissionAndContinue(() => {
        router.push(`/student/checkin/${sessionId}`);
      });
    },
    [router],
  );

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
      <TimeStatusCard
        sessions={sessions}
        locationPermission={locationPermission}
        onRequireLocationPermission={handleRequireLocationPermission}
      />

      {/* Location access permission & check right below check-in card */}
      <LocationPermissionCard
        ref={locationCardRef}
        onPermissionChange={setLocationPermission}
      />

      {/* At Risk Courses Warnings */}
      <AtRiskCourses courses={stats?.atRiskCourses || []} />

      {/* Location Guide (Replaced Quick Actions) */}
      <LocationGuide />

      {/* Today's schedule */}
      <TodaySchedule sessions={sessions} />
    </div>
  );
}
