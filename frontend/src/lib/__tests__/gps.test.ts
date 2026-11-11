import { afterEach, expect, it, vi } from 'vitest';
import { acquireGps, GPS_TIMEOUT_MS } from '../gps';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

function device() {
  let success: PositionCallback;
  let error: PositionErrorCallback;
  const geo = {
    watchPosition: vi.fn((s: PositionCallback, e: PositionErrorCallback) => {
      success = s; error = e; return 7;
    }),
    clearWatch: vi.fn(),
  } as unknown as Geolocation;
  return { geo, success: () => success({ coords: { latitude: 1, longitude: 2, accuracy: 10 } } as GeolocationPosition),
    error: (code: number) => error({ code, message: 'test' } as GeolocationPositionError) };
}

it('waits beyond the former 8 second limit and cleans up on success', async () => {
  vi.useFakeTimers();
  const d = device(); const task = acquireGps(d.geo);
  await vi.advanceTimersByTimeAsync(16000);
  d.success();
  expect(await task.promise).toMatchObject({ data: { latitude: 1 } });
  expect(d.geo.clearWatch).toHaveBeenCalledWith(7);
  expect(vi.getTimerCount()).toBe(0);
});

it('bounds silent browsers, ignores late callbacks, and permits a fresh retry', async () => {
  vi.useFakeTimers();
  const d = device(); const first = acquireGps(d.geo);
  await vi.advanceTimersByTimeAsync(GPS_TIMEOUT_MS);
  expect(await first.promise).toMatchObject({ reason: 'GPS_TIMEOUT', code: 3 });
  d.success();
  const retry = acquireGps(d.geo); d.success();
  expect(await retry.promise).toHaveProperty('data');
  expect(d.geo.watchPosition).toHaveBeenCalledTimes(2);
});

it.each([[1, 'GPS_PERMISSION_DENIED'], [2, 'GPS_POSITION_UNAVAILABLE'], [3, 'GPS_TIMEOUT']])('preserves error code %s', async (code, reason) => {
  const d = device(); const task = acquireGps(d.geo); d.error(code as number);
  expect(await task.promise).toMatchObject({ code, reason });
});

it('settles cancellation without accepting late positions', async () => {
  const d = device(); const task = acquireGps(d.geo); task.cancel(); d.success();
  expect(await task.promise).toEqual({ reason: 'GPS_CANCELLED', code: null });
  expect(d.geo.clearWatch).toHaveBeenCalledWith(7);
});
