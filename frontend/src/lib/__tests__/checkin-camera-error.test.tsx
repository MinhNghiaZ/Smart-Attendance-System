import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import FaceVerifyStep from "@/app/(mobile)/student/checkin/[session_id]/_components/FaceVerifyStep";
import { cropFaceToSquare } from "@/lib/utils/imageCrop";
import toast from "react-hot-toast";

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "vi",
}));
vi.mock("react-hot-toast", () => ({ default: { error: vi.fn() } }));
vi.mock("@/lib/api/hooks/useMediaPipeFace", () => ({
  useMediaPipeFace: () => ({
    isModelLoaded: true,
    detectFace: () => ({
      faceDetected: true,
      confidence: 0.99,
      status: "good",
      boundingBox: { originX: 0, originY: 0, width: 100, height: 100 },
    }),
  }),
}));
vi.mock("@/app/(mobile)/student/_utils/CameraPolyfill", () => ({
  CameraPolyfill: {
    getUserMedia: vi.fn(async () => ({ getTracks: () => [] })),
  },
}));
vi.mock("@/app/(mobile)/student/_utils/VirtualCameraGuard", () => ({
  checkForVirtualCamera: vi.fn(async () => ({ isVirtual: false })),
}));
vi.mock("@/lib/utils/imageCrop", () => ({
  cropFaceToSquare: vi.fn(() => {
    throw new Error("canvas failure");
  }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("shows capture failure inline and pauses automatic capture until retry", async () => {
  vi.stubGlobal("React", React);
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
  const onVerify = vi.fn();
  const onReset = vi.fn();
  const { container } = render(
    <FaceVerifyStep
      onVerify={onVerify}
      onReset={onReset}
      isProcessing={false}
    />,
  );
  await act(async () => {});
  await act(async () => {
    fireEvent.loadedMetadata(container.querySelector("video")!);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(250);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3500);
  });
  expect(screen.getByRole("alert").textContent).toContain("cameraCaptureError");
  expect(onVerify).not.toHaveBeenCalled();
  expect(toast.error).not.toHaveBeenCalled();
  const attempts = vi.mocked(cropFaceToSquare).mock.calls.length;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10000);
  });
  expect(cropFaceToSquare).toHaveBeenCalledTimes(attempts);
  fireEvent.click(screen.getByRole("button", { name: "retry" }));
  expect(onReset).not.toHaveBeenCalled(); // Capture retry preserves the registration flow.
  expect(screen.queryByRole("alert")).toBeNull();
});
