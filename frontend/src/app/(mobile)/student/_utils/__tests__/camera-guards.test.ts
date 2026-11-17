import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  checkForVirtualCamera,
  checkStreamLabel,
} from '../VirtualCameraGuard';
import { parseCameraError } from '../cameraErrors';
import { CameraPolyfill } from '../CameraPolyfill';

function createMockStream(trackLabels: string[]): MediaStream {
  return {
    getVideoTracks: () => trackLabels.map((label) => ({ label })),
  } as unknown as MediaStream;
}

describe('Student Camera Security & Polyfill Utilities', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // ── 1. VirtualCameraGuard ──────────────────────────────────────────────────

  describe('VirtualCameraGuard.ts', () => {
    it('detects virtual camera immediately from active MediaStream track label', async () => {
      const obsStream = createMockStream(['OBS Virtual Camera']);
      const res = await checkForVirtualCamera(obsStream);
      expect(res.isVirtual).toBe(true);
      expect(res.suspiciousDeviceName).toBe('OBS Virtual Camera');
      expect(res.matchedKeyword).toBe('obs');

      const syncCheck = checkStreamLabel(obsStream);
      expect(syncCheck.isVirtual).toBe(true);
      expect(syncCheck.deviceName).toBe('OBS Virtual Camera');
    });

    it('checkStreamLabel returns false when stream has no video tracks or clean hardware label', () => {
      expect(checkStreamLabel(createMockStream([]))).toEqual({
        isVirtual: false,
        deviceName: '',
      });
      expect(checkStreamLabel(createMockStream(['Integrated Webcam (0c45:6710)']))).toEqual({
        isVirtual: false,
        deviceName: 'Integrated Webcam (0c45:6710)',
      });
    });

    it('detects blacklisted virtual cameras via navigator.mediaDevices.enumerateDevices', async () => {
      const suspiciousLabels = [
        'ManyCam Virtual Webcam',
        'Snap Camera',
        'DroidCam Source 3',
        'Iriun Webcam',
        'XSplit VCam',
        'Simulated Video Input',
      ];

      for (const badLabel of suspiciousLabels) {
        Object.defineProperty(navigator, 'mediaDevices', {
          value: {
            enumerateDevices: vi.fn().mockResolvedValue([
              { kind: 'audioinput', label: 'Microphone' },
              { kind: 'videoinput', label: '' }, // Empty label ignored
              { kind: 'videoinput', label: badLabel },
            ]),
          },
          configurable: true,
        });

        const res = await checkForVirtualCamera(null);
        expect(res.isVirtual).toBe(true);
        expect(res.suspiciousDeviceName).toBe(badLabel);
        expect(res.totalVideoDevices).toBe(2);
      }
    });

    it('passes clean hardware webcams and handles missing/failing enumerateDevices gracefully', async () => {
      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          enumerateDevices: vi.fn().mockResolvedValue([
            { kind: 'videoinput', label: 'FaceTime HD Camera (Built-in)' },
            { kind: 'videoinput', label: 'Back Dual Wide Camera' },
          ]),
        },
        configurable: true,
      });

      const clean = await checkForVirtualCamera(
        createMockStream(['FaceTime HD Camera (Built-in)']),
      );
      expect(clean.isVirtual).toBe(false);
      expect(clean.totalVideoDevices).toBe(2);

      // Missing enumerateDevices
      Object.defineProperty(navigator, 'mediaDevices', {
        value: undefined,
        configurable: true,
      });
      const noMedia = await checkForVirtualCamera(null);
      expect(noMedia.isVirtual).toBe(false);
    });
  });

  // ── 2. cameraErrors ────────────────────────────────────────────────────────

  describe('cameraErrors.ts (Bilingual VI/EN)', () => {
    it('maps all standard DOMException camera error types in both Vietnamese and English', () => {
      const cases: Array<{
        err: string | DOMException;
        icon: 'permission' | 'hardware' | 'busy' | 'unknown';
        viTitle: string;
        enTitle: string;
      }> = [
        {
          err: 'NotAllowedError',
          icon: 'permission',
          viTitle: 'Chưa cấp quyền camera',
          enTitle: 'Camera Access Denied',
        },
        {
          err: new DOMException('Denied', 'PermissionDeniedError'),
          icon: 'permission',
          viTitle: 'Chưa cấp quyền camera',
          enTitle: 'Camera Access Denied',
        },
        {
          err: 'NotFoundError',
          icon: 'hardware',
          viTitle: 'Không tìm thấy camera',
          enTitle: 'No Camera Found',
        },
        {
          err: 'DevicesNotFoundError',
          icon: 'hardware',
          viTitle: 'Không tìm thấy camera',
          enTitle: 'No Camera Found',
        },
        {
          err: 'NotReadableError',
          icon: 'busy',
          viTitle: 'Camera đang bận',
          enTitle: 'Camera in Use',
        },
        {
          err: 'TrackStartError',
          icon: 'busy',
          viTitle: 'Camera đang bận',
          enTitle: 'Camera in Use',
        },
        {
          err: 'OverconstrainedError',
          icon: 'hardware',
          viTitle: 'Độ phân giải không tương thích',
          enTitle: 'Unsupported Camera Resolution',
        },
        {
          err: 'ConstraintNotSatisfiedError',
          icon: 'hardware',
          viTitle: 'Độ phân giải không tương thích',
          enTitle: 'Unsupported Camera Resolution',
        },
        {
          err: 'SecurityError',
          icon: 'permission',
          viTitle: 'Yêu cầu kết nối an toàn (HTTPS)',
          enTitle: 'HTTPS Required for Camera',
        },
        {
          err: 'AbortError',
          icon: 'hardware',
          viTitle: 'Mất kết nối camera',
          enTitle: 'Camera Connection Interrupted',
        },
        {
          err: 'WeirdHardwareFault',
          icon: 'unknown',
          viTitle: 'Không thể mở camera',
          enTitle: 'Camera Error',
        },
      ];

      for (const c of cases) {
        const viRes = parseCameraError(c.err, 'vi');
        expect(viRes.iconType).toBe(c.icon);
        expect(viRes.title).toBe(c.viTitle);

        const enRes = parseCameraError(c.err, 'en');
        expect(enRes.iconType).toBe(c.icon);
        expect(enRes.title).toBe(c.enTitle);
        expect(viRes.description.length).toBeGreaterThan(20);
        expect(enRes.description.length).toBeGreaterThan(20);
        expect(viRes.description).not.toBe(enRes.description);
      }
    });
  });

  // ── 3. CameraPolyfill ──────────────────────────────────────────────────────

  describe('CameraPolyfill.ts', () => {
    it('detects modern/legacy APIs, checks permissions, and runs camera diagnostics', async () => {
      const mockStream = createMockStream(['Built-in Camera']);
      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: vi.fn().mockResolvedValue(mockStream),
        },
        configurable: true,
      });
      Object.defineProperty(navigator, 'permissions', {
        value: {
          query: vi.fn().mockResolvedValue({ state: 'granted' }),
        },
        configurable: true,
      });

      expect(CameraPolyfill.isModernAPIAvailable()).toBe(true);
      const diag = CameraPolyfill.getDiagnostics();
      expect(diag.modernAPI).toBe(true);

      const perm = await CameraPolyfill.checkPermissions();
      expect(perm.state).toBe('granted');
      expect(perm.canRequest).toBe(true);

      const testRes = await CameraPolyfill.testCamera();
      expect(testRes.success).toBe(true);
      expect(testRes.stream).toBe(mockStream);
    });

    it('falls back to legacy getUserMedia or throws when no API exists', async () => {
      Object.defineProperty(navigator, 'mediaDevices', {
        value: undefined,
        configurable: true,
      });
      (navigator as any).webkitGetUserMedia = undefined;

      expect(CameraPolyfill.isModernAPIAvailable()).toBe(false);
      expect(CameraPolyfill.isLegacyAPIAvailable()).toBe(false);
      await expect(CameraPolyfill.getUserMedia({ video: true })).rejects.toThrow(
        'Trình duyệt này không hỗ trợ truy cập máy ảnh.',
      );
    });
  });
});
