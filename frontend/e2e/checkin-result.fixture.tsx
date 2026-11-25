"use client";

import { useTranslations } from "next-intl";
import CheckinInlineError from "../src/app/(mobile)/student/checkin/[session_id]/_components/CheckinInlineError";
import { use, useState } from "react";
import CheckinResult from "../src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult";
import MobileHeader from "../src/components/layout/student/MobileHeader";
import type { CheckinResult as Result } from "../src/app/(mobile)/student/checkin/[session_id]/_types";

export default function Fixture({
  searchParams,
}: {
  searchParams: Promise<{ case?: string }>;
}) {
  const t = useTranslations("Student");
  const [action, setAction] = useState("");
  const key = use(searchParams).case || "all-pass";
  const cases: Record<string, Result> = {
    late: { status: "late" },
    locked: { status: "locked", failureReason: "LOCKED_BY_MANUAL" },
    timeout: { status: "failed", failureReason: "TIMEOUT" },
    skipped: { status: "present" },
    legacy: { status: "present" },
    "all-pass": { status: "present" },
    "gps-warning": { status: "present", note: "[AUTO] [WARNING] OUT_OF_RANGE" },
    "gps-missing": { status: "present", note: "[AUTO] [WARNING] GPS_MISSING" },
    "face-too-close": { status: "absent", failureReason: "FACE_TOO_CLOSE" },
    "face-failed": {
      status: "absent",
      failureReason: "LOW_SIMILARITY",
      note: "[AUTO] LOW_SIMILARITY",
    },
    "one-pass": {
      status: "absent",
      failureReason: "LOW_SIMILARITY",
      note: "[AUTO] LOW_SIMILARITY | OUT_OF_RANGE",
    },
    pending: { status: "present", note: "[AUTO] PENDING_FACE_REVIEW" },
  };
  const hasSummary = !["locked", "timeout", "legacy"].includes(key);
  const gpsWarning = ["gps-warning", "gps-missing", "one-pass"].includes(key);
  const faceFailed = ["face-too-close", "face-failed", "one-pass"].includes(key);
  const summary: Result["verificationSummary"] = hasSummary
    ? {
        passedSteps:
          key === "skipped"
            ? 1
            : 3 - Number(gpsWarning) - Number(faceFailed || key === "pending"),
        totalSteps: key === "skipped" ? 1 : 3,
        layers: {
          network: "passed",
          gps:
            key === "skipped" ? "skipped" : gpsWarning ? "warning" : "passed",
          face:
            key === "skipped"
              ? "skipped"
              : faceFailed
                ? "failed"
                : key === "pending"
                  ? "pending_review"
                  : "passed",
        },
        faceStatus:
          key === "skipped"
            ? "skipped"
            : faceFailed
              ? "failed"
              : key === "pending"
                ? "pending_review"
                : "matched",
        faceSimilarity: null,
        gpsReason: gpsWarning
          ? key === "gps-missing"
            ? "GPS_MISSING"
            : "OUT_OF_RANGE"
          : null,
        failureReason: faceFailed ? cases[key].failureReason ?? null : null,
      }
    : undefined;
  return (
    <div className="min-h-dvh bg-[#f0f6ff] flex flex-col pb-6">
      <MobileHeader title="Điểm danh" showBack={false} />
      <div className="flex-1 flex flex-col justify-start">
        <div className="w-full max-w-md mx-auto">
          {key === "inline-error" ? (
            <div className="px-5 py-6">
              <CheckinInlineError
                message={t("checkinInline.submitError")}
                onRetry={() => setAction("retry")}
              />
            </div>
          ) : (
            <CheckinResult
              result={{
                ...cases[key],
                verificationSummary: summary,
                subjectName: "Lập trình ứng dụng Web",
                checkedInAt: "2026-11-17T01:05:00.000Z",
              }}
              faceAttempts={1}
              onRetry={() => setAction("retry")}
              onStartReRegistration={() => setAction("register")}
              onOpenGpsGuide={() => setAction("gps")}
            />
          )}
          <output data-testid="action">{action}</output>
        </div>
      </div>
    </div>
  );
}
