"use client";

import { usePathname } from "next/navigation";
import BottomTabBar from "./BottomTabBar";

interface StudentLayoutWrapperProps {
  children: React.ReactNode;
}

export default function StudentLayoutWrapper({ children }: StudentLayoutWrapperProps) {
  const pathname = usePathname() || "";
  const isImmersivePage = pathname.includes('/checkin/') || pathname.includes('/face-register');

  return (
    <div className="min-h-screen bg-student-bg">
      <div className={`max-w-[480px] mx-auto min-h-screen bg-white relative ${isImmersivePage ? '' : 'pb-20'}`}>
        {children}
      </div>
      {!isImmersivePage && <BottomTabBar />}
    </div>
  );
}
