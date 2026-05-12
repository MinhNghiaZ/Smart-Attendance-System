"use client";
import { useState, useCallback } from 'react';
import type { Student } from '../_types';

export function useAttendance(students: Student[]) {
  const [attendance, setAttendance] = useState(
    students.reduce((acc, s) => ({ ...acc, [s.id]: s.status }), {} as Record<string, string>)
  );

  const handleStatusChange = useCallback((studentId: string, status: string) => {
    setAttendance(prev => ({ ...prev, [studentId]: status }));
  }, []);

  return { attendance, handleStatusChange };
}
