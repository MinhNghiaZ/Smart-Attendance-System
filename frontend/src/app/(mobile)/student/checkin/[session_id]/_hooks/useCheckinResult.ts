'use client';

import { useEffect, useRef } from 'react';
import { apiClient } from '@/lib/api-client';
import { createEventSource } from '@/lib/realtime/event-source';
import type { CheckinResult } from '../_types';

const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS = 45_000;
const SSE_FALLBACK_DELAY_MS = 4000;
const MOCK_MODE = process.env.NEXT_PUBLIC_REALTIME_MODE === 'mock';

interface CheckinResultEventData {
  jobId: string;
  status: 'processing' | 'present' | 'late' | 'absent' | 'failed';
  attendanceStatus?: string;
  failureReason?: string;
  attendanceId?: string;
}

export interface UseCheckinResultOptions {
  jobId: string | null;
  subjectName?: string;
  enabled: boolean;
  onResult: (result: CheckinResult) => void;
  onTimeout?: () => void;
}

/**
 * Delivers the check-in job result: SSE first, existing polling as fallback,
 * and a mock emitter when NEXT_PUBLIC_REALTIME_MODE=mock.
 */
export function useCheckinResult({
  jobId,
  subjectName,
  enabled,
  onResult,
  onTimeout,
}: UseCheckinResultOptions): void {
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled || !jobId) return;
    startedAtRef.current = Date.now();

    let done = false;
    type TerminalCheckinResult = Omit<CheckinResultEventData, 'status'> & {
      status: 'present' | 'late' | 'absent' | 'failed';
    };
    const resolve = (data: TerminalCheckinResult) => {
      if (done) return;
      done = true;
      onResult({
        status: data.status,
        failureReason: data.failureReason,
        attendanceId: data.attendanceId,
        subjectName,
        checkedInAt: new Date().toISOString(),
      });
    };

    if (MOCK_MODE) {
      const timer = setTimeout(() => {
        resolve({ jobId, status: 'present' });
      }, 2000);
      return () => clearTimeout(timer);
    }

    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let closeSse: (() => void) | null = null;
    let closed = false;

    const pollOnce = async () => {
      if (closed || done) return;
      if (Date.now() - startedAtRef.current > POLL_TIMEOUT_MS) {
        onTimeout?.();
        return;
      }
      try {
        const res = await apiClient.get<CheckinResultEventData>(
          `/attendance/jobs/${encodeURIComponent(jobId)}/status`,
        );
        if (res.data.status === 'processing') {
          pollTimer = setTimeout(pollOnce, POLL_INTERVAL_MS);
        } else {
          resolve(res.data as TerminalCheckinResult);
        }
      } catch {
        pollTimer = setTimeout(pollOnce, POLL_INTERVAL_MS);
      }
    };

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setTimeout(pollOnce, POLL_INTERVAL_MS);
    };

    try {
      closeSse = createEventSource(`/attendance/jobs/${encodeURIComponent(jobId)}/events`, {
        types: ['checkin-result'],
        onEvent: ({ type, data }) => {
          if (type === 'checkin-result' && !done) {
            resolve(data as TerminalCheckinResult);
          }
        },
        onClose: () => {
          // SSE closed without a result (timeout/error) → fall back to polling
          if (!closed && !done) startPolling();
        },
      });
    } catch {
      startPolling();
    }

    // If SSE produces nothing in 4s, fall back to polling.
    const fallbackTimer = setTimeout(startPolling, SSE_FALLBACK_DELAY_MS);

    return () => {
      closed = true;
      closeSse?.();
      clearTimeout(fallbackTimer);
      if (pollTimer) clearTimeout(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, enabled]);
}
