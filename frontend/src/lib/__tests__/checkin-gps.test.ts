import { act, renderHook, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useCheckin } from '@/app/(mobile)/student/checkin/[session_id]/_hooks';
import { apiClient } from '@/lib/api-client';
import { GPS_TIMEOUT_MS } from '../gps';

vi.mock('@/lib/api-client', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }));
vi.mock('next/navigation', () => ({ useParams: () => ({ session_id: 'session' }) }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/app/(mobile)/student/checkin/[session_id]/_hooks/useCheckinResult', () => ({ useCheckinResult: vi.fn() }));

let success: PositionCallback;
beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: [] });
  vi.mocked(apiClient.post).mockResolvedValue({ status: 200, data: { jobId: 'job' } });
  vi.stubGlobal('navigator', { onLine: true, userAgent: 'test', geolocation: {
    watchPosition: vi.fn((s: PositionCallback) => { success = s; return 1; }),
    clearWatch: vi.fn(),
  } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('does not POST missing GPS, then submits coordinates after a fresh retry', async () => {
  const { result } = renderHook(() => useCheckin());
  let submit!: Promise<void>;
  await act(async () => { submit = result.current.handleFaceCapture('image'); });
  await act(async () => { await vi.advanceTimersByTimeAsync(GPS_TIMEOUT_MS); await submit; });
  expect(apiClient.post).not.toHaveBeenCalled();
  expect(result.current.checkinResult?.failureReason).toBe('GPS_TIMEOUT');
  act(() => result.current.handleRetry());
  await act(async () => {
    success({ coords: { latitude: 11, longitude: 106, accuracy: 20 } } as GeolocationPosition);
    await result.current.handleFaceCapture('image');
  });
  expect(apiClient.post).toHaveBeenCalledWith('/attendance/check-in', {
    sessionId: 'session', imageBase64: 'image', gpsLat: 11, gpsLng: 106,
  });
});

it('does not submit if unmounted during acquisition', async () => {
  const { result, unmount } = renderHook(() => useCheckin());
  let submit!: Promise<void>;
  await act(async () => { submit = result.current.handleFaceCapture('image'); });
  unmount();
  await submit;
  expect(apiClient.post).not.toHaveBeenCalled();
});

it('allows sessions configured without GPS to reach server validation', async () => {
  vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: [{ sessionId: 'session', validations: { gpsEnabled: false } }] });
  const { result } = renderHook(() => useCheckin());
  await act(async () => {});
  await act(async () => { await result.current.handleFaceCapture('image'); });
  expect(apiClient.post).toHaveBeenCalledWith('/attendance/check-in', { sessionId: 'session', imageBase64: 'image' });
});
