"use client";

import { usePathname, useRouter } from "next/navigation";
import BottomTabBar from "./BottomTabBar";
import { useCurrentUser } from "@/lib/api/hooks/auth";
import { useEffect } from "react";
import { PiSpinner } from "react-icons/pi";
import { ApiError } from "@/lib/errors";

interface StudentLayoutWrapperProps {
  children: React.ReactNode;
}

export default function StudentLayoutWrapper({ children }: StudentLayoutWrapperProps) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const isImmersivePage = pathname.includes('/checkin/') || pathname.includes('/face-register');

  const { data: user, isError, isLoading, error } = useCurrentUser();

  useEffect(() => {
    // Chỉ redirect khi lỗi là 401 auth thực sự (token không hợp lệ / bị thu hồi).
    // KHÔNG redirect khi mạng lag, timeout, hay server lỗi tạm thời.
    if (isError && error instanceof ApiError && error.statusCode === 401) {
      router.push('/login');
    } else if (user && user.role !== 'student') {
      if (user.role === 'lecturer') {
        router.replace('/lecturer/dashboard');
      } else if (user.role === 'admin') {
        router.replace('/admin/dashboard');
      } else {
        router.replace('/login');
      }
    }
  }, [isError, error, user, router]);

  if (isError || (user && user.role !== 'student')) return null;

  return (
    <div className="min-h-dvh bg-surface-bg w-full overflow-x-hidden">
      <div className={`max-w-[480px] w-full mx-auto min-h-dvh bg-surface-bg relative overflow-x-hidden ${isImmersivePage ? '' : 'pb-20'}`}>
        {isLoading ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <PiSpinner className="animate-spin text-4xl text-primary" />
          </div>
        ) : (
          children
        )}
      </div>
      {!isImmersivePage && <BottomTabBar />}
    </div>
  );
}
