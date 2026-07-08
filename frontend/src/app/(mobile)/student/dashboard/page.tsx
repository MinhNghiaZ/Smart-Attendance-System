'use client';

import DashboardHeader from './_components/DashboardHeader';
import TimeStatusCard from './_components/TimeStatusCard';
import LocationGuide from './_components/LocationGuide';
import TodaySchedule from './_components/TodaySchedule';
import { MOCK_USER, MOCK_TODAY_SESSIONS } from './_utils';

export default function StudentDashboardPage() {
  return (
    <div className="min-h-screen bg-surface-bg pb-24 text-text-primary transition-colors duration-200">
      {/* Header with gradient background */}
      <DashboardHeader user={MOCK_USER} />

      {/* Floating time & status card (overlaps header) */}
      <TimeStatusCard />

      {/* Location Guide (Replaced Quick Actions) */}
      <LocationGuide />

      {/* Today's schedule */}
      <TodaySchedule sessions={MOCK_TODAY_SESSIONS} />
    </div>
  );
}
