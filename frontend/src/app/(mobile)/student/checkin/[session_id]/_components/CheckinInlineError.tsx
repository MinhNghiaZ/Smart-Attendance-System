"use client";

import { useTranslations } from "next-intl";
import { PiWarningCircle, PiArrowCounterClockwise } from "react-icons/pi";

export default function CheckinInlineError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const t = useTranslations("Student.checkinInline");
  return (
    <div
      role="alert"
      className="mb-5 w-full rounded-2xl border border-red-200 bg-red-50 p-4 text-red-950"
    >
      <div className="flex items-start gap-2.5">
        <PiWarningCircle
          size={22}
          className="mt-0.5 shrink-0 text-red-700"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-bold">{t("title")}</p>
          <p className="mt-1 text-sm leading-6">{message}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 text-sm font-semibold text-red-800 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        <PiArrowCounterClockwise size={18} aria-hidden="true" />
        {t("retry")}
      </button>
    </div>
  );
}
