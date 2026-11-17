import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCheckin } from "@/app/(mobile)/student/checkin/[session_id]/_hooks";
import { apiClient } from "@/lib/api-client";
import toast from "react-hot-toast";

vi.mock("@/lib/api-client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({ session_id: "session" }),
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("react-hot-toast", () => ({ default: { error: vi.fn() } }));
vi.mock(
  "@/app/(mobile)/student/checkin/[session_id]/_hooks/useCheckinResult",
  () => ({ useCheckinResult: vi.fn() }),
);

beforeEach(() => {
  vi.mocked(apiClient.get).mockResolvedValue({
    status: 200,
    data: [{ sessionId: "session", validations: { gpsEnabled: false } }],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("keeps a readable inline submission error until retry and never triggers a toast", async () => {
  vi.mocked(apiClient.post).mockRejectedValue(
    new Error("Internal network details"),
  );
  const { result } = renderHook(() => useCheckin());
  await act(async () => {});
  await act(async () => {
    await result.current.handleFaceCapture("image");
  });
  expect(result.current.currentStep).toBe("face");
  expect(result.current.isProcessing).toBe(false);
  expect(result.current.submissionError).toBe("checkinInline.submitError");
  expect(toast.error).not.toHaveBeenCalled();
  act(() => result.current.handleRetry());
  expect(result.current.submissionError).toBeNull();
});

it("clears re-registration mode and its ref after an inline rejection", async () => {
  vi.mocked(apiClient.post).mockRejectedValue({
    response: {
      status: 400,
      data: { message: "INVALID_RE_REGISTRATION: internal details" },
    },
  });
  const { result } = renderHook(() => useCheckin());
  await act(async () => {});
  act(() => result.current.handleStartReRegistration());
  await act(async () => {
    await result.current.handleFaceCapture("image");
  });
  expect(result.current.submissionError).toBe(
    "checkinInline.invalidRegistration",
  );
  expect(result.current.isReRegistrationMode).toBe(false);
  vi.mocked(apiClient.post).mockResolvedValue({
    status: 200,
    data: { jobId: "job" },
  });
  await act(async () => {
    await result.current.handleFaceCapture("image");
  });
  expect(apiClient.post).toHaveBeenLastCalledWith("/attendance/check-in", {
    sessionId: "session",
    imageBase64: "image",
  });
  expect(result.current.submissionError).toBeNull();
  expect(toast.error).not.toHaveBeenCalled();
});
