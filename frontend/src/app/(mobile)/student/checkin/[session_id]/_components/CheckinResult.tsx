"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  PiCheckCircle,
  PiXCircle,
  PiWarning,
  PiClock,
  PiLockKey,
  PiWifiHigh,
  PiNavigationArrow,
  PiScanSmiley,
  PiArrowCounterClockwise,
  PiClockCounterClockwise,
  PiMinusCircle,
  PiBookOpen,
} from "react-icons/pi";
import type { CheckinResult as Result } from "../_types";

interface Props {
  result: Result;
  onRetry: () => void;
  onStartReRegistration?: () => void;
  faceAttempts?: number;
  onOpenGpsGuide?: () => void;
}

const tones = {
  passed: "text-emerald-800 bg-emerald-50",
  warning: "text-amber-900 bg-amber-50",
  failed: "text-red-800 bg-red-50",
  pending_review: "text-amber-900 bg-amber-50",
  skipped: "text-slate-600 bg-slate-100",
  unknown: "text-slate-600 bg-slate-100",
};
const layerIcons = {
  network: PiWifiHigh,
  gps: PiNavigationArrow,
  face: PiScanSmiley,
};
const gpsCodes = [
  "OUT_OF_RANGE",
  "GPS_MISSING",
  "INVALID_COORDS",
  "ROOM_NOT_FOUND",
  "GPS_PERMISSION_DENIED",
  "GPS_TIMEOUT",
  "GPS_POSITION_UNAVAILABLE",
  "GPS_UNSUPPORTED",
];
const terminalReasons = [
  "SESSION_NOT_FOUND",
  "NOT_ENROLLED",
  "SESSION_CANCELLED",
  "SESSION_COMPLETED",
  "CHECKIN_EXPIRED",
  "SESSION_NOT_STARTED",
  "ALREADY_CHECKED_IN",
  "LOCKED_BY_MANUAL",
  "LATE_EXCEEDED",
];

export default function CheckinResult({
  result,
  onRetry,
  onStartReRegistration,
  faceAttempts = 0,
  onOpenGpsGuide,
}: Props) {
  const t = useTranslations("Student.CheckinResult");
  const locale = useLocale();
  const summary = result.verificationSummary;
  const pending = summary
    ? summary.faceStatus === "pending_review"
    : Boolean(result.note?.includes("PENDING_FACE_REVIEW"));
  const success = result.status === "present" || result.status === "late";
  const locked = result.status === "locked";
  const reason = result.failureReason || summary?.failureReason;
  const gpsReason =
    summary?.gpsReason ||
    gpsCodes.find((code) => reason === code || result.note?.includes(code));
  const canRetry =
    !success && !pending && !locked && !terminalReasons.includes(reason || "");
  const canRegister =
    canRetry &&
    faceAttempts >= 1 &&
    [
      "LOW_SIMILARITY",
      "FACE_RECOGNITION_BELOW_THRESHOLD",
      "FACE_NOT_MATCHED",
    ].includes(reason || "");
  const tone =
    pending || locked || result.status === "failed" || result.status === "late"
      ? "warning"
      : success
        ? "passed"
        : "failed";
  const appearance =
    tone === "passed"
      ? {
          icon: "from-emerald-500 to-emerald-700 shadow-emerald-200/60",
          halo: "border-emerald-100/70",
          text: "text-emerald-950",
          card: "border-emerald-200 bg-emerald-50/70",
          detail: "text-emerald-800",
        }
      : tone === "warning"
        ? {
            icon: "from-amber-400 to-amber-600 shadow-amber-200/60",
            halo: "border-amber-100/70",
            text: "text-amber-950",
            card: "border-amber-200 bg-amber-50/70",
            detail: "text-amber-900",
          }
        : {
            icon: "from-red-400 to-red-600 shadow-red-200/60",
            halo: "border-red-100/70",
            text: "text-red-950",
            card: "border-red-200 bg-red-50/70",
            detail: "text-red-800",
          };
  const StatusIcon =
    pending || result.status === "late"
      ? PiClock
      : locked
        ? PiLockKey
        : success
          ? PiCheckCircle
          : result.status === "failed"
            ? PiWarning
            : PiXCircle;
  const titleKey = pending
    ? "reviewTitle"
    : locked
      ? "titleLocked"
      : result.status === "failed"
        ? "titleFailed"
        : result.status === "late"
          ? "titleLate"
          : success
            ? "titlePresent"
            : "unsuccessfulTitle";
  const subtitleKey = pending
    ? "reviewHelp"
    : locked
      ? "subtitleLocked"
      : result.status === "failed"
        ? "subtitleFailed"
        : success
          ? gpsReason
            ? "recordedWithWarning"
            : result.status === "late"
              ? "subtitleLate"
              : "allDone"
          : "retryHelp";
  const failureMessage = (code: string) =>
    t.has(`failure_${code}`)
      ? t(`failure_${code}`)
      : t("failure_UNKNOWN_ERROR");
  const date = result.checkedInAt ? new Date(result.checkedInAt) : null;
  const timestamp =
    date && !Number.isNaN(date.getTime())
      ? new Intl.DateTimeFormat(locale, {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }).format(date)
      : "—";
  const buttonBase =
    "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600";

  return (
    <section
      className="px-5 py-7 text-slate-900"
      aria-labelledby="checkin-result-title"
    >
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="mb-6 text-center"
      >
        <div
          className={`relative isolate mx-auto mb-5 mt-2 flex size-20 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-lg ${appearance.icon}`}
        >
          <span
            aria-hidden="true"
            className={`absolute -inset-3 -z-10 rounded-full border-[12px] ${appearance.halo}`}
          />
          <StatusIcon size={42} aria-hidden="true" />
        </div>
        <h2
          id="checkin-result-title"
          className={`text-2xl font-bold leading-tight tracking-tight ${appearance.text}`}
        >
          {t(titleKey)}
        </h2>
        <p className={`mt-2 text-sm leading-6 ${appearance.detail}`}>
          {t(subtitleKey)}
        </p>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white px-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-4">
          <h3 className="text-sm font-semibold">{t("verificationTitle")}</h3>
          <span
            data-testid="verification-count"
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${summary && summary.passedSteps === summary.totalSteps && summary.totalSteps > 0 ? tones.passed : tones.warning}`}
          >
            {summary
              ? summary.totalSteps > 0
                ? t("verifiedCount", {
                    passed: summary.passedSteps,
                    total: summary.totalSteps,
                  })
                : t("noChecks")
              : t("detailsUnavailable")}
          </span>
        </div>
        <ul className="divide-y divide-slate-100">
          {(["network", "gps", "face"] as const).map((layer) => {
            const outcome = summary?.layers[layer] || "unknown";
            const Icon = layerIcons[layer];
            const OutcomeIcon =
              outcome === "passed"
                ? PiCheckCircle
                : outcome === "failed"
                  ? PiXCircle
                  : outcome === "warning"
                    ? PiWarning
                    : outcome === "pending_review"
                      ? PiClock
                      : PiMinusCircle;
            const detail =
              layer === "gps" && gpsReason
                ? failureMessage(gpsReason)
                : layer === "face" && outcome === "failed" && reason
                  ? failureMessage(reason)
                  : layer === "network" && outcome === "failed"
                    ? failureMessage("IP_NOT_ALLOWED")
                    : null;
            return (
              <li key={layer} data-testid={`layer-${layer}`} className="py-3.5">
                <div className="flex items-center gap-2.5">
                  <Icon
                    size={20}
                    className="shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                  <span className="flex-1 text-sm font-medium">
                    {t(`layer_${layer}`)}
                  </span>
                  <span
                    className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${tones[outcome]}`}
                  >
                    <OutcomeIcon size={15} aria-hidden="true" />
                    {t(`outcome_${outcome}`)}
                  </span>
                </div>
                {detail && (
                  <p className="mt-2 pl-[30px] text-sm leading-5 text-slate-600">
                    {detail}
                  </p>
                )}
                {layer === "gps" && gpsReason && onOpenGpsGuide && (
                  <button
                    type="button"
                    onClick={onOpenGpsGuide}
                    className="ml-[30px] mt-1 min-h-11 text-sm font-semibold text-blue-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    {t("gpsSoftWarningBtn")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {reason &&
        (!summary ||
          terminalReasons.includes(reason) ||
          result.status === "failed") &&
        !pending && (
          <p className="mt-4 text-sm leading-6 text-slate-700">
            {failureMessage(reason)}
          </p>
        )}
      {reason === "IP_NOT_ALLOWED" && (
        <p className="mt-4 text-sm leading-6 text-slate-700">{t("wifiDesc")}</p>
      )}
      {pending && (
        <p className="mt-4 text-sm leading-6 text-amber-900">
          {t("reviewNext")}
        </p>
      )}

      <div
        className={`my-5 flex items-start gap-3 rounded-3xl border p-4 text-sm ${appearance.card}`}
      >
        <PiBookOpen
          size={23}
          aria-hidden="true"
          className={`mt-0.5 shrink-0 ${appearance.detail}`}
        />
        <div className="space-y-1.5">
          <p className={`font-semibold ${appearance.text}`}>
            {result.subjectName || "—"}
          </p>
          <p className={`text-xs leading-5 ${appearance.detail}`}>
            {t(success && !pending ? "time" : "attemptTime")} · {timestamp}
          </p>
        </div>
      </div>
      <div className="space-y-2">
        {canRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`${buttonBase} bg-blue-600 text-white hover:bg-blue-700`}
          >
            <PiArrowCounterClockwise size={18} aria-hidden="true" />
            {t("retry")}
          </button>
        )}
        {canRegister && onStartReRegistration && (
          <div>
            <button
              type="button"
              onClick={onStartReRegistration}
              className={`${buttonBase} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
            >
              <PiScanSmiley size={18} aria-hidden="true" />
              {t("reRegisterBtn")}
            </button>
            <p className="px-1 pt-2 text-xs leading-5 text-slate-600">
              {t("reRegisterHint")}
            </p>
          </div>
        )}
        <Link
          href="/student/history"
          className={`${buttonBase} ${canRetry ? "text-slate-600 hover:bg-white" : "border-2 border-blue-500 text-blue-700 hover:bg-blue-50"}`}
        >
          <PiClockCounterClockwise size={18} aria-hidden="true" />
          {t("backToHistory")}
        </Link>
      </div>
    </section>
  );
}
