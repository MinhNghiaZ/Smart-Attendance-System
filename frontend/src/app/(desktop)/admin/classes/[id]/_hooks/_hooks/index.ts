import { useState } from 'react';
import type { AttendanceStatus } from '../_types';
import { MOCK_SESSION_STUDENTS } from '../_utils';

export function useAttendance() {
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>(() => {
    const initial: Record<string, AttendanceStatus> = {};
    MOCK_SESSION_STUDENTS.forEach((s) => {
      initial[s.enrollmentId] = s.status;
    });
    return initial;
  });

  const handleStatusChange = (enrollmentId: string, status: AttendanceStatus) => {
    setAttendance((prev) => ({ ...prev, [enrollmentId]: status }));
  };

  return { attendance, handleStatusChange };
}
