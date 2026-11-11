export const GPS_TIMEOUT_MS = 20_000;

export type GpsOutcome =
  | { data: { latitude: number; longitude: number; accuracy: number } }
  | { reason: string; code: number | null };

/** One acquisition, one deadline. Cancellation also settles all awaiting callers. */
export function acquireGps(geolocation: Geolocation | undefined) {
  let finish!: (result: GpsOutcome) => void;
  let done = false;
  let watchId: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const startedAt = Date.now();
  const promise = new Promise<GpsOutcome>((resolve) => {
    finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (watchId !== undefined) geolocation?.clearWatch(watchId);
      if ('reason' in result && result.reason !== 'GPS_CANCELLED') {
        // Deliberately omit coordinates and biometric data from diagnostics.
        console.warn('[GPS]', { ...result, elapsedMs: Date.now() - startedAt,
          timeoutMs: GPS_TIMEOUT_MS, userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent });
      }
      resolve(result);
    };
    if (!geolocation) {
      finish({ reason: 'GPS_UNSUPPORTED', code: null });
      return;
    }
    timer = setTimeout(() => finish({ reason: 'GPS_TIMEOUT', code: 3 }), GPS_TIMEOUT_MS);
    try {
      watchId = geolocation.watchPosition(
        ({ coords }) => finish({ data: { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy } }),
        ({ code }) => finish({ code, reason: code === 1 ? 'GPS_PERMISSION_DENIED' : code === 3 ? 'GPS_TIMEOUT' : 'GPS_POSITION_UNAVAILABLE' }),
        { enableHighAccuracy: true, maximumAge: 0, timeout: GPS_TIMEOUT_MS },
      );
      if (done) geolocation.clearWatch(watchId);
    } catch {
      finish({ reason: 'GPS_POSITION_UNAVAILABLE', code: 2 });
    }
  });
  return { startedAt, promise, cancel: () => finish({ reason: 'GPS_CANCELLED', code: null }) };
}
