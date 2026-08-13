'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createEventSource } from './event-source';

const MOCK_MODE = process.env.NEXT_PUBLIC_REALTIME_MODE === 'mock';

export interface LiveRosterItem {
  enrollmentId: string;
  studentId: string;
  fullName: string;
  username: string;
  status: string;
  checkedInAt?: string;
  checkInMethod?: string;
  note?: string;
}

export interface LiveAttendanceUpdate extends LiveRosterItem {
  sessionId: string;
  attendanceId: string;
  failureReason?: string;
}

export type LiveConnectionState = 'connecting' | 'open' | 'closed' | 'mock';

export interface UseLiveAttendanceOptions {
  sessionId: string | null;
  mockRoster?: LiveRosterItem[];
  enabled?: boolean;
}

/**
 * Live lecturer feed for a class session. Connects to
 * GET /attendance/sessions/:sessionId/live (SSE) and merges the initial
 * roster snapshot with subsequent attendance-update events. When
 * NEXT_PUBLIC_REALTIME_MODE=mock, renders from mockRoster + a timed update
 * so UI work can proceed before the backend is wired in.
 */
export function useLiveAttendance({
  sessionId,
  mockRoster,
  enabled = true,
}: UseLiveAttendanceOptions) {
  const mockRosterRef = useRef<LiveRosterItem[]>(mockRoster ?? []);

  useEffect(() => {
    mockRosterRef.current = mockRoster ?? [];
  }, [mockRoster]);

  const [snapshot, setSnapshot] = useState<LiveRosterItem[]>([]);
  const [updates, setUpdates] = useState<LiveAttendanceUpdate[]>([]);
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('closed');

  useEffect(() => {
    if (!enabled || !sessionId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConnectionState('closed');
      return;
    }

    if (MOCK_MODE) {
      setSnapshot(mockRosterRef.current);
      setConnectionState('mock');
      const timer = setTimeout(() => {
        const first = mockRosterRef.current[0];
        if (!first) return;
        setUpdates((prev) => [
          ...prev,
          {
            sessionId,
            attendanceId: 'mock-attendance',
            enrollmentId: first.enrollmentId,
            studentId: first.studentId,
            fullName: first.fullName,
            username: first.username,
            status: 'present',
            checkedInAt: new Date().toISOString(),
          },
        ]);
      }, 3000);
      return () => clearTimeout(timer);
    }

    setConnectionState('connecting');
    const close = createEventSource(
      `/attendance/sessions/${encodeURIComponent(sessionId)}/live`,
      {
        types: ['snapshot', 'attendance-update'],
        onEvent: ({ type, data }) => {
          if (type === 'snapshot') {
            setSnapshot(data as LiveRosterItem[]);
            setConnectionState('open');
          } else if (type === 'attendance-update') {
            setUpdates((prev) => [...prev, data as LiveAttendanceUpdate]);
          }
        },
        onClose: () => setConnectionState('closed'),
      },
    );
    return close;
  }, [sessionId, enabled]);

  const roster = useCallback(() => {
    const map = new Map(snapshot.map((r) => [r.enrollmentId, r]));
    for (const u of updates) map.set(u.enrollmentId, u);
    return [...map.values()];
  }, [snapshot, updates]);

  return { snapshot, updates, roster, connectionState };
}
