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
let failure: PositionErrorCallback;
beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(apiClient.get).mockResolvedValue({ status: 200, data: [] });
  vi.mocked(apiClient.post).mockResolvedValue({ status: 200, data: { jobId: 'job' } });
  vi.stubGlobal('navigator', { onLine: true, userAgent: 'test', geolocation: {
    watchPosition: vi.fn((s: PositionCallback, e: PositionErrorCallback) => { success = s; failure = e; return 1; }),
    clearWatch: vi.fn(),
  } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('waits for the GPS deadline, submits without coordinates, then uses a fresh fix on retry', async () => {
  const { result } = renderHook(() => useCheckin());
  let submit!: Promise<void>;
  await act(async () => { submit = result.current.handleFaceCapture('image'); });
  expect(apiClient.post).not.toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(GPS_TIMEOUT_MS); await submit; });
  expect(apiClient.post).toHaveBeenCalledTimes(1);
  expect(apiClient.post).toHaveBeenLastCalledWith('/attendance/check-in', { sessionId: 'session', imageBase64: 'image' });
  expect(result.current.checkinResult).toBeNull(); // Only the server decides attendance.
  expect(result.current.currentStep).toBe('submitting');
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

it('submits without invented coordinates when GPS permission is denied', async () => {
  const { result } = renderHook(() => useCheckin());
  let submit!: Promise<void>;
  await act(async () => { submit = result.current.handleFaceCapture('image'); });
  await act(async () => {
    failure({ code: 1, message: 'Denied' } as GeolocationPositionError);
    await submit;
  });
  expect(result.current.isGpsPermissionDenied).toBe(true);
  expect(apiClient.post).toHaveBeenCalledWith('/attendance/check-in', { sessionId: 'session', imageBase64: 'image' });
  expect(result.current.checkinResult).toBeNull();
});
