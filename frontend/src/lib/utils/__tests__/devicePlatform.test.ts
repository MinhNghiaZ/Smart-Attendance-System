import { describe, it, expect } from 'vitest';
import { detectPlatform } from '../devicePlatform';

describe('detectPlatform', () => {
  it('detects iPhone from userAgent', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    expect(detectPlatform(ua)).toBe('ios');
  });

  it('detects iPad from userAgent', () => {
    const ua =
      'Mozilla/5.0 (iPad; CPU OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(detectPlatform(ua)).toBe('ios');
  });

  it('detects iPad in desktop Safari mode (MacIntel + maxTouchPoints > 1)', () => {
    const ua =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15';
    expect(detectPlatform(ua, 'MacIntel', 5)).toBe('ios');
  });

  it('detects Android from userAgent', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
    expect(detectPlatform(ua)).toBe('android');
  });

  it('defaults to android for other/desktop platforms', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    expect(detectPlatform(ua)).toBe('android');
  });
});
