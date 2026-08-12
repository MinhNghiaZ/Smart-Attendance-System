"use client";

import { usePathname, useRouter } from "next/navigation";
import BottomTabBar from "./BottomTabBar";
import { useCurrentUser } from "@/lib/api/hooks/auth";
import { useEffect } from "react";
import { PiSpinner } from "react-icons/pi";

interface StudentLayoutWrapperProps {
  children: React.ReactNode;
}

export default function StudentLayoutWrapper({ children }: StudentLayoutWrapperProps) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const isImmersivePage = pathname.includes('/checkin/') || pathname.includes('/face-register');

  const { data: user, isError, isLoading } = useCurrentUser();

  useEffect(() => {
    if (isError) {
      router.push('/login');
    } else if (user && user.role !== 'student') {
      router.push('/login');
    }
  }, [isError, user, router]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-bg">
        <PiSpinner className="animate-spin text-4xl text-primary" />
      </div>
    );
  }

  if (isError || (user && user.role !== 'student')) return null;

  return (
    <div className="min-h-dvh bg-surface-bg w-full overflow-x-hidden">
      <div className={`max-w-[480px] w-full mx-auto min-h-dvh bg-surface-bg relative overflow-x-hidden ${isImmersivePage ? '' : 'pb-20'}`}>
        {children}
      </div>
      {!isImmersivePage && <BottomTabBar />}
    </div>
  );
}
