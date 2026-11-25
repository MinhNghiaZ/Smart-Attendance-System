import { describe, expect, it, vi } from 'vitest';
import { evaluateFacePosition, selectPrimaryDetection } from '@/lib/api/hooks/useMediaPipeFace';
import { cropFaceToSquare } from '@/lib/utils/imageCrop';

describe('Close-up Face Edge Case (Frontend -> Backend NO_FACE_DETECTED prevention)', () => {
  describe('selectPrimaryDetection (classroom background classmate filter)', () => {
    it('selects the foreground student face with largest area even if a small background face has higher confidence', () => {
      const smallBackgroundClassmate = {
        categories: [{ score: 0.96, index: 0, categoryName: '', displayName: '' }],
        boundingBox: { originX: 350, originY: 80, width: 65, height: 65, angle: 0 },
        keypoints: [],
      };
      const foregroundStudent = {
        categories: [{ score: 0.88, index: 0, categoryName: '', displayName: '' }],
        boundingBox: { originX: 140, originY: 190, width: 200, height: 200, angle: 0 },
        keypoints: [],
      };

      const selected = selectPrimaryDetection([smallBackgroundClassmate, foregroundStudent]);
      expect(selected).toBe(foregroundStudent);
    });
  });

  describe('evaluateFacePosition', () => {
    it('rejects a centered face when the required crop exceeds the camera frame', () => {
      expect(evaluateFacePosition(
        { originX: 120, originY: 200, width: 240, height: 240, angle: 0 },
        480,
        640
      )).toBe('too_close');
    });

    it('marks faceRatio between 0.53 and 0.65 as too_close (previously slipped through as good)', () => {
      // 290px on a 480x640 video -> faceRatio = 290/480 = 0.604
      // MediaPipe inner face box of 60.4% means full head is ~85% of frame width -> too close!
      const status = evaluateFacePosition(
        { originX: 95, originY: 160, width: 290, height: 290, angle: 0 },
        480,
        640
      );
      expect(status).toBe('too_close');
    });

    it('marks face whose top edge is too close to top of frame (clipped forehead) as too_close when moderately large', () => {
      // originY = 20 on 640px height (only 3.1% from top edge -> forehead is cut off!)
      const status = evaluateFacePosition(
        { originX: 130, originY: 20, width: 220, height: 220, angle: 0 },
        480,
        640
      );
      expect(status).toBe('too_close');
    });

    it('accepts a well-positioned face with comfortable margin (faceRatio ~0.40)', () => {
      const status = evaluateFacePosition(
        { originX: 144, originY: 200, width: 192, height: 192, angle: 0 },
        480,
        640
      );
      expect(status).toBe('good');
    });
  });

  describe('cropFaceToSquare on close-up faces', () => {
    it('preserves padding scale on 400x400 canvas even when desired cropSize exceeds video minEdge', () => {
      const drawImageCalls: number[][] = [];
      const fakeCtx = {
        fillStyle: '',
        filter: 'none',
        fillRect: vi.fn(),
        translate: vi.fn(),
        scale: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        drawImage: vi.fn((_img: unknown, ...args: number[]) => {
          drawImageCalls.push(args);
        }),
      };

      const createElementSpy = vi.spyOn(document, 'createElement').mockReturnValue({
        width: 0,
        height: 0,
        getContext: () => fakeCtx,
        toDataURL: () => 'data:image/jpeg;base64,FAKE',
      } as unknown as HTMLCanvasElement);

      const fakeVideo = {
        videoWidth: 480,
        videoHeight: 640,
      } as unknown as HTMLVideoElement;

      // Face is 300x300 on 480x640 video -> desired cropSize with paddingRatio=1.0 is 600px (> 480px)
      const result = cropFaceToSquare(
        fakeVideo,
        { originX: 90, originY: 170, width: 300, height: 300, angle: 0 },
        1.0,
        true
      );

      expect(result).toBe('data:image/jpeg;base64,FAKE');
      // The foreground drawImage call should draw into a sub-rectangle of the 400x400 canvas
      // (destW < 400) rather than stretching the clamped 480px video width across the entire 400px canvas!
      const lastCall = drawImageCalls[drawImageCalls.length - 1];
      const destW = lastCall[6];
      expect(destW).toBeLessThan(360);

      createElementSpy.mockRestore();
    });
  });
});
