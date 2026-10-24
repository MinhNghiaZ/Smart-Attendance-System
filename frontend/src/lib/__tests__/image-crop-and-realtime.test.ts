import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { cropFaceToSquare } from '../utils/imageCrop';
import { createEventSource } from '../realtime/event-source';
import { useLiveAttendance } from '../realtime/useLiveAttendance';

describe('Image 1:1 Cropping & Realtime SSE Hook (imageCrop.ts, event-source.ts, useLiveAttendance.ts)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // ── 1. cropFaceToSquare ────────────────────────────────────────────────────

  describe('cropFaceToSquare (1:1 aspect ratio & clamping)', () => {
    it('returns null when video has 0 width or canvas 2d context is unavailable', () => {
      const zeroVideo = { videoWidth: 0, videoHeight: 0 } as HTMLVideoElement;
      expect(
        cropFaceToSquare(zeroVideo, {
          originX: 10,
          originY: 10,
          width: 100,
          height: 100,
          angle: 0,
        }),
      ).toBeNull();
    });

    it('crops 1:1 square (400x400), handles normalized [0..1] coordinates, clamps edges, and mirrors', () => {
      const drawImageSpy = vi.fn();
      const translateSpy = vi.fn();
      const scaleSpy = vi.fn();
      const fillRectSpy = vi.fn();

      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        fillStyle: '',
        fillRect: fillRectSpy,
        translate: translateSpy,
        scale: scaleSpy,
        drawImage: drawImageSpy,
      } as unknown as CanvasRenderingContext2D);
      vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
        'data:image/jpeg;base64,CROPPED_400x400',
      );

      const video = { videoWidth: 1280, videoHeight: 720 } as HTMLVideoElement;

      // Normalized bbox near top-left corner to trigger negative clamping
      const resMirrored = cropFaceToSquare(
        video,
        { originX: 0.01, originY: 0.01, width: 0.2, height: 0.2, angle: 0 },
        1.0,
        true,
      );
      expect(resMirrored).toBe('data:image/jpeg;base64,CROPPED_400x400');
      expect(translateSpy).toHaveBeenCalledWith(400, 0);
      expect(scaleSpy).toHaveBeenCalledWith(-1, 1);
      expect(drawImageSpy).toHaveBeenCalledWith(
        video,
        0, // Clamped left edge
        0, // Clamped top edge
        expect.any(Number),
        expect.any(Number),
        0,
        0,
        400,
        400,
      );

      // Pixel bbox near bottom-right corner without mirror
      translateSpy.mockClear();
      const resUnmirrored = cropFaceToSquare(
        video,
        { originX: 1150, originY: 600, width: 200, height: 200, angle: 0 },
        1.0,
        false,
      );
      expect(resUnmirrored).toBe('data:image/jpeg;base64,CROPPED_400x400');
      expect(translateSpy).not.toHaveBeenCalled();
    });
  });

  // ── 2. createEventSource & useLiveAttendance ───────────────────────────────

  describe('createEventSource & useLiveAttendance SSE', () => {
    let listeners: Record<string, (e: MessageEvent<string>) => void> = {};
    let mockClose = vi.fn();
    let onOpenInstance: (() => void) | null = null;

    beforeEach(() => {
      listeners = {};
      mockClose = vi.fn();
      onOpenInstance = null;

      class MockEventSource {
        url: string;
        withCredentials: boolean;
        onopen: (() => void) | null = null;
        onerror: (() => void) | null = null;

        constructor(url: string, opts?: { withCredentials?: boolean }) {
          this.url = url;
          this.withCredentials = opts?.withCredentials ?? false;
          setTimeout(() => {
            onOpenInstance = this.onopen;
            this.onopen?.();
          }, 0);
        }

        addEventListener(type: string, cb: (e: MessageEvent<string>) => void) {
          listeners[type] = cb;
        }

        close() {
          mockClose();
        }
      }

      (globalThis as any).EventSource = MockEventSource;
    });

    it('parses JSON and raw text SSE events and invokes onClose on teardown', () => {
      const received: any[] = [];
      const onClose = vi.fn();

      const close = createEventSource('/attendance/jobs/j1/events', {
        types: ['checkin-result'],
        onEvent: (msg) => received.push(msg),
        onClose,
      });

      listeners['checkin-result']({
        data: JSON.stringify({ status: 'present' }),
      } as MessageEvent<string>);
      listeners['checkin-result']({
        data: 'plain-text-payload',
      } as MessageEvent<string>);

      expect(received).toEqual([
        { type: 'checkin-result', data: { status: 'present' } },
        { type: 'checkin-result', data: 'plain-text-payload' },
      ]);

      close();
      expect(mockClose).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('useLiveAttendance merges initial snapshot with live attendance-update events', () => {
      const { result, unmount } = renderHook(() =>
        useLiveAttendance({ sessionId: 'sess-01', enabled: true }),
      );

      expect(result.current.connectionState).toBe('connecting');

      act(() => {
        listeners['snapshot']?.({
          data: JSON.stringify([
            {
              enrollmentId: 'enr-1',
              studentId: 'stu-1',
              fullName: 'Nguyen Van A',
              username: 'stu_01',
              status: 'pending',
            },
            {
              enrollmentId: 'enr-2',
              studentId: 'stu-2',
              fullName: 'Tran Thi B',
              username: 'stu_02',
              status: 'absent',
            },
          ]),
        } as MessageEvent<string>);
      });

      expect(result.current.connectionState).toBe('open');
      expect(result.current.roster()).toHaveLength(2);

      // Emit live check-in update for enr-1
      act(() => {
        listeners['attendance-update']?.({
          data: JSON.stringify({
            enrollmentId: 'enr-1',
            studentId: 'stu-1',
            fullName: 'Nguyen Van A',
            username: 'stu_01',
            status: 'present',
            sessionId: 'sess-01',
            attendanceId: 'att-1',
          }),
        } as MessageEvent<string>);
      });

      const merged = result.current.roster();
      expect(merged.find((r) => r.enrollmentId === 'enr-1')?.status).toBe(
        'present',
      );
      expect(merged.find((r) => r.enrollmentId === 'enr-2')?.status).toBe(
        'absent',
      );

      unmount();
      expect(mockClose).toHaveBeenCalled();
    });
  });
});
