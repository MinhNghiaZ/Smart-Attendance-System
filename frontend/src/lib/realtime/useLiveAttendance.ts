'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createEventSource } from './event-source';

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

export type LiveConnectionState = 'connecting' | 'open' | 'closed';

export interface UseLiveAttendanceOptions {
  sessionId: string | null;
  enabled?: boolean;
}

/**
 * Live lecturer feed for a class session. Connects to
 * GET /attendance/sessions/:sessionId/live (SSE) and merges the initial
 * roster snapshot with subsequent attendance-update events.
 */
export function useLiveAttendance({
  sessionId,
  enabled = true,
}: UseLiveAttendanceOptions) {
  const [snapshot, setSnapshot] = useState<LiveRosterItem[]>([]);
  const [updates, setUpdates] = useState<LiveAttendanceUpdate[]>([]);
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('closed');

  useEffect(() => {
    if (!enabled || !sessionId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConnectionState('closed');
      return;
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
