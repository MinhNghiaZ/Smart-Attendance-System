export type MobilePlatform = 'ios' | 'android';

export function detectPlatform(
  customUserAgent?: string,
  customPlatform?: string,
  customMaxTouchPoints?: number,
): MobilePlatform {
  if (typeof window === 'undefined' && !customUserAgent) {
    return 'android';
  }

  const ua =
    customUserAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const plat =
    customPlatform ??
    (typeof navigator !== 'undefined' ? navigator.platform : '');
  const touchPoints =
    customMaxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);

  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (plat === 'MacIntel' && touchPoints > 1);

  if (isIOS) return 'ios';
  return 'android';
}
