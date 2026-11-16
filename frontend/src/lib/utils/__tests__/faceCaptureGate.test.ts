import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ detect: vi.fn(), t: (key: string) => key }));
vi.mock('next-intl', () => ({ useTranslations: () => mocks.t }));
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  FaceDetector: { createFromOptions: async () => ({ detectForVideo: mocks.detect, close: vi.fn() }) },
}));
import { useMediaPipeFace } from '@/lib/api/hooks/useMediaPipeFace';

afterEach(() => vi.restoreAllMocks());

it('resets auto-capture on a head turn and requires a full frontal hold again', async () => {
  const capture = vi.fn();
  const { result, unmount } = renderHook(() => useMediaPipeFace(capture, true));
  await waitFor(() => expect(result.current.isModelLoaded).toBe(true));
  const video = { readyState: 4, videoWidth: 480, videoHeight: 640 } as HTMLVideoElement;
  const frame = (time: number, noseX: number) => {
    vi.spyOn(performance, 'now').mockReturnValue(time);
    mocks.detect.mockReturnValue({ detections: [{
      categories: [{ score: 0.95 }],
      boundingBox: { originX: 144, originY: 200, width: 192, height: 192 },
      keypoints: [[190, 240], [290, 240], [noseX, 290], [240, 330]].map(([x, y]) => ({ x: x / 480, y: y / 640 })),
    }] });
    let status;
    act(() => { status = result.current.detectFace(video).status; });
    return status;
  };
  expect(frame(100, 240)).toBe('good');
  expect(frame(1500, 275)).toBe('not_facing_camera');
  expect(capture).not.toHaveBeenCalled();
  expect(frame(1600, 240)).toBe('good');
  frame(3000, 240);
  expect(capture).not.toHaveBeenCalled();
  frame(3100, 240);
  expect(capture).toHaveBeenCalledTimes(1);
  unmount();
});
