"use client";
import React, { useState, useRef, useEffect, useMemo } from "react";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import { getLocalizedCourseName } from "../_utils/course-name";
import {
  PiClock,
  PiDotsThreeVertical,
  PiArrowsClockwise,
  PiXCircle,
  PiChalkboardTeacher,
  PiCaretLeft,
  PiCaretRight,
  PiMapPinDuotone,
  PiArrowSquareOut,
  PiUsersDuotone,
} from "react-icons/pi";
import clsx from "clsx";
import type { TimetableSession } from "@/lib/api/hooks/timetable";

// ── Time Slot Definitions ─────────────────────────────────────────────────────

export interface TimeSlot {
  start: string;
  end: string;
  label: string;
  rightLabel: string;
  isFullHour: boolean;
}

export const STANDARD_SLOTS: TimeSlot[] = [
  { start: "07:30", end: "08:00", label: "07:30", rightLabel: "07:30", isFullHour: false },
  { start: "08:00", end: "08:30", label: "08:00", rightLabel: "08:00", isFullHour: true },
  { start: "08:30", end: "09:00", label: "08:30", rightLabel: "08:30", isFullHour: false },
  { start: "09:00", end: "09:30", label: "09:00", rightLabel: "09:00", isFullHour: true },
  { start: "09:30", end: "10:00", label: "09:30", rightLabel: "09:30", isFullHour: false },
  { start: "10:00", end: "10:30", label: "10:00", rightLabel: "10:00", isFullHour: true },
  { start: "10:30", end: "11:00", label: "10:30", rightLabel: "10:30", isFullHour: false },
  { start: "11:00", end: "11:30", label: "11:00", rightLabel: "11:00", isFullHour: true },
  { start: "11:30", end: "12:00", label: "11:30", rightLabel: "11:30", isFullHour: false },
  { start: "12:00", end: "12:30", label: "12:00", rightLabel: "12:00", isFullHour: true },
  { start: "12:30", end: "13:00", label: "12:30", rightLabel: "12:30", isFullHour: false },
  { start: "13:00", end: "13:30", label: "13:00", rightLabel: "13:00", isFullHour: true },
  { start: "13:30", end: "14:00", label: "13:30", rightLabel: "13:30", isFullHour: false },
  { start: "14:00", end: "14:30", label: "14:00", rightLabel: "14:00", isFullHour: true },
  { start: "14:30", end: "15:00", label: "14:30", rightLabel: "14:30", isFullHour: false },
  { start: "15:00", end: "15:30", label: "15:00", rightLabel: "15:00", isFullHour: true },
  { start: "15:30", end: "16:00", label: "15:30", rightLabel: "15:30", isFullHour: false },
  { start: "16:00", end: "16:30", label: "16:00", rightLabel: "16:00", isFullHour: true },
  { start: "16:30", end: "17:00", label: "16:30", rightLabel: "16:30", isFullHour: false },
  { start: "17:00", end: "17:30", label: "17:00", rightLabel: "17:00", isFullHour: true },
];

export const EVENING_SLOTS: TimeSlot[] = [
  { start: "17:30", end: "18:00", label: "17:30", rightLabel: "17:30", isFullHour: false },
  { start: "18:00", end: "18:30", label: "18:00", rightLabel: "18:00", isFullHour: true },
  { start: "18:30", end: "19:00", label: "18:30", rightLabel: "18:30", isFullHour: false },
  { start: "19:00", end: "19:30", label: "19:00", rightLabel: "19:00", isFullHour: true },
  { start: "19:30", end: "20:00", label: "19:30", rightLabel: "19:30", isFullHour: false },
  { start: "20:00", end: "20:30", label: "20:00", rightLabel: "20:00", isFullHour: true },
  { start: "20:30", end: "21:00", label: "20:30", rightLabel: "20:30", isFullHour: false },
];

export const SLOT_HEIGHT = 38; // Compact 38px per 30-min slot (760px total for daytime)

const DAYS = [
  { key: "Monday", jsDay: 1, labelKey: "dayShortMon", fullLabelKey: "dayMonday" },
  { key: "Tuesday", jsDay: 2, labelKey: "dayShortTue", fullLabelKey: "dayTuesday" },
  { key: "Wednesday", jsDay: 3, labelKey: "dayShortWed", fullLabelKey: "dayWednesday" },
  { key: "Thursday", jsDay: 4, labelKey: "dayShortThu", fullLabelKey: "dayThursday" },
  { key: "Friday", jsDay: 5, labelKey: "dayShortFri", fullLabelKey: "dayFriday" },
  { key: "Saturday", jsDay: 6, labelKey: "dayShortSat", fullLabelKey: "daySaturday" },
  { key: "Sunday", jsDay: 0, labelKey: "dayShortSun", fullLabelKey: "daySunday" },
];

function timeToMinutes(t: string): number {
  if (!t) return 0;
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

function isSameDay(d1: Date, d2: Date): boolean {
  return (
    d1.getUTCFullYear() === d2.getUTCFullYear() &&
    d1.getUTCMonth() === d2.getUTCMonth() &&
    d1.getUTCDate() === d2.getUTCDate()
  );
}

// ── Course Theme Color Mapping ────────────────────────────────────────────────

export interface ThemeConfig {
  border: string;
  bg: string;
  titleColor: string;
  textColor: string;
  badgeBg: string;
  isCancelled?: boolean;
}

const REGULAR_THEME: ThemeConfig = {
  border: "#2b7fff",
  bg: "#eff6ff",
  titleColor: "#0f172a",
  textColor: "#1e3a8a",
  badgeBg: "#2b7fff",
};

const MAKEUP_THEME: ThemeConfig = {
  border: "#9333ea",
  bg: "#faf5ff",
  titleColor: "#3b0764",
  textColor: "#581c87",
  badgeBg: "#9333ea",
};

const CONFLICT_THEME: ThemeConfig = {
  border: "#d97706",
  bg: "#fffbeb",
  titleColor: "#78350f",
  textColor: "#92400e",
  badgeBg: "#d97706",
};

const CANCELLED_THEME: ThemeConfig = {
  border: "#94a3b8",
  bg: "#f1f5f9",
  titleColor: "#64748b",
  textColor: "#64748b",
  badgeBg: "#64748b",
  isCancelled: true,
};

function getCourseTheme(
  isOverride: boolean,
  isCancelled: boolean,
  isConflict: boolean
): ThemeConfig {
  if (isCancelled) return CANCELLED_THEME;
  if (isConflict) return CONFLICT_THEME;
  if (isOverride) return MAKEUP_THEME;
  return REGULAR_THEME;
}

// ── WeeklyGrid Component ──────────────────────────────────────────────────────

interface WeeklyGridProps {
  sessions: TimetableSession[];
  weekStart: Date; // Monday of the displayed week
  showEvening?: boolean;
  onPrevWeek?: () => void;
  onNextWeek?: () => void;
  onReschedule: (s: TimetableSession) => void;
  onCancel: (s: TimetableSession) => void;
  enrollmentBySection?: Record<string, number>;
}

export function WeeklyGrid({
  sessions,
  weekStart,
  showEvening = false,
  onPrevWeek,
  onNextWeek,
  onReschedule,
  onCancel,
  enrollmentBySection = {},
}: WeeklyGridProps) {
  const t = useTranslations("Lecturer.Timetable");
  const locale = useLocale();
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOut(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveMenuId(null);
      }
    }
    if (activeMenuId) {
      document.addEventListener("mousedown", onClickOut);
    }
    return () => document.removeEventListener("mousedown", onClickOut);
  }, [activeMenuId]);

  const hasEveningSession = useMemo(() => {
    return sessions.some((s) => timeToMinutes(s.endTime) > timeToMinutes("17:30"));
  }, [sessions]);

  const slots = useMemo(() => {
    if (showEvening || hasEveningSession) {
      return [...STANDARD_SLOTS, ...EVENING_SLOTS];
    }
    return STANDARD_SLOTS;
  }, [showEvening, hasEveningSession]);

  const baseMinutes = timeToMinutes(slots[0]?.start || "07:30");
  const totalHeight = slots.length * SLOT_HEIGHT;

  // Vietnam current date (UTC+7)
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, TimetableSession[]>();
    for (const s of sessions) {
      const list = map.get(s.sessionDate) ?? [];
      list.push(s);
      map.set(s.sessionDate, list);
    }
    return map;
  }, [sessions]);

  const getStatusLabel = (status: TimetableSession["effectiveStatus"]) => {
    if (status === "completed") return t("statusCompleted");
    if (status === "ongoing") return t("statusOngoing");
    if (status === "cancelled") return t("statusCancelled");
    return t("statusScheduled");
  };

  return (
    <div className="w-full flex-1 min-h-0 bg-surface-card border border-surface-border rounded-2xl shadow-sm overflow-hidden flex flex-col">
      <div className="flex-1 min-h-0 overflow-auto min-w-full custom-scrollbar">
        <div className="min-w-[960px] select-none">
          {/* ── Table Header Row ── */}
          <div className="grid grid-cols-[68px_repeat(7,1fr)_52px] border-b border-surface-border bg-surface-bg/95 sticky top-0 z-20 backdrop-blur-xs">
            {/* Left Nav Header Cell */}
            <div className="h-12 border-r border-surface-border flex items-center justify-center">
              {onPrevWeek && (
                <button
                  onClick={onPrevWeek}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-surface-card border border-surface-border text-text-secondary hover:text-amber-600 hover:border-amber-500/40 hover:bg-surface-card-hover transition-all shadow-xs cursor-pointer"
                  title={t("prevWeek")}
                  aria-label={t("prevWeek")}
                >
                  <PiCaretLeft size={16} />
                </button>
              )}
            </div>

            {/* 7 Day Header Columns */}
            {DAYS.map((day, idx) => {
              const dayDate = addDays(weekStart, idx);
              const dateStr = dayDate.toISOString().slice(0, 10);
              const daySessions = sessionsByDate.get(dateStr) ?? [];
              const isCurrDay = isSameDay(dayDate, vnNow);
              const dayNum = String(dayDate.getUTCDate()).padStart(2, "0");
              const monthNum = String(dayDate.getUTCMonth() + 1).padStart(2, "0");

              return (
                <div
                  key={day.key}
                  className={clsx(
                    "h-12 border-r px-2 flex flex-col items-center justify-center text-center transition-colors relative",
                    isCurrDay
                      ? "bg-gradient-to-b from-amber-500/25 to-amber-500/10 border-b-[3px] border-b-amber-500 border-r-amber-500/40 border-l border-l-amber-500/40 shadow-inner"
                      : daySessions.length > 0
                      ? "bg-surface-card border-surface-border"
                      : "bg-surface-bg/40 border-surface-border"
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={clsx(
                        "text-[11px] font-extrabold uppercase tracking-wider",
                        isCurrDay ? "text-amber-600 dark:text-amber-400" : "text-text-secondary"
                      )}
                    >
                      {t(day.fullLabelKey as any)}
                    </span>
                    {isCurrDay && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-amber-500 text-white uppercase tracking-tight shadow-2xs">
                        {locale === "vi" ? "Hôm nay" : "Today"}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className={clsx(
                        "text-[11px] font-mono font-extrabold",
                        isCurrDay
                          ? "px-2 py-0.2 rounded-full bg-amber-500 text-white shadow-2xs leading-tight"
                          : "text-text-primary"
                      )}
                    >
                      {dayNum}/{monthNum}
                    </span>
                    {daySessions.length > 0 && !isCurrDay && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-blue-500"
                        title={`${daySessions.length} ${locale === "vi" ? "buổi dạy" : "sessions"}`}
                      />
                    )}
                  </div>
                </div>
              );
            })}

            {/* Right Nav Header Cell */}
            <div className="h-12 flex items-center justify-center">
              {onNextWeek && (
                <button
                  onClick={onNextWeek}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-surface-card border border-surface-border text-text-secondary hover:text-amber-600 hover:border-amber-500/40 hover:bg-surface-card-hover transition-all shadow-xs cursor-pointer"
                  title={t("nextWeek")}
                  aria-label={t("nextWeek")}
                >
                  <PiCaretRight size={16} />
                </button>
              )}
            </div>
          </div>

          {/* ── Table Body Grid ── */}
          <div
            className="grid grid-cols-[68px_repeat(7,1fr)_52px] relative"
            style={{ height: `${totalHeight}px` }}
          >
            {/* Left Column: Time Interval Labels */}
            <div className="border-r border-surface-border bg-surface-bg/30 flex flex-col">
              {slots.map((slot, sIdx) => (
                <div
                  key={`left-${sIdx}`}
                  className={clsx(
                    "px-2 flex items-center justify-center font-mono whitespace-nowrap",
                    slot.isFullHour
                      ? "border-b border-surface-border/40 text-[11px] font-bold text-text-secondary bg-surface-bg/40"
                      : "border-b border-dashed border-surface-border/30 text-[10px] font-medium text-text-muted/70"
                  )}
                  style={{ height: `${SLOT_HEIGHT}px` }}
                >
                  {slot.label}
                </div>
              ))}
            </div>

            {/* 7 Day Columns */}
            {DAYS.map((day, idx) => {
              const dayDate = addDays(weekStart, idx);
              const dateStr = dayDate.toISOString().slice(0, 10);
              const daySessions = sessionsByDate.get(dateStr) ?? [];
              const isCurrDay = isSameDay(dayDate, vnNow);

              return (
                <div
                  key={day.key}
                  className={clsx(
                    "relative h-full",
                    isCurrDay
                      ? "bg-amber-500/[0.08] dark:bg-amber-500/[0.12] border-r-2 border-l-2 border-amber-500/35"
                      : "border-r border-surface-border/50"
                  )}
                >
                  {/* Background slot grid lines */}
                  {slots.map((slot, sIdx) => (
                    <div
                      key={`bg-${sIdx}`}
                      className={clsx(
                        "w-full",
                        slot.isFullHour
                          ? "border-b border-surface-border/40"
                          : "border-b border-dashed border-surface-border/25"
                      )}
                      style={{ height: `${SLOT_HEIGHT}px` }}
                    />
                  ))}

                  {/* Render Session Cards on top of background lines */}
                  {daySessions.map((session) => {
                    const startMin = timeToMinutes(session.startTime);
                    const endMin = timeToMinutes(session.endTime);

                    let startIndex = Math.max(0, Math.floor((startMin - baseMinutes) / 30));
                    let endIndex = Math.min(slots.length, Math.ceil((endMin - baseMinutes) / 30));
                    if (endIndex <= startIndex) endIndex = startIndex + 1;
                    const span = endIndex - startIndex;

                    const topPx = startIndex * SLOT_HEIGHT + 2;
                    const heightPx = Math.max(span * SLOT_HEIGHT - 4, 36);

                    const overlapping = daySessions.filter((other) => {
                      if (other.sessionId === session.sessionId) return false;
                      const oStart = timeToMinutes(other.startTime);
                      const oEnd = timeToMinutes(other.endTime);
                      return !(endMin <= oStart || oEnd <= startMin);
                    });

                    const isConflict = overlapping.length > 0;
                    let leftStyle = "4px";
                    let widthStyle = "calc(100% - 8px)";

                    if (isConflict) {
                      const allInGroup = [session, ...overlapping].sort(
                        (a, b) =>
                          timeToMinutes(a.startTime) - timeToMinutes(b.startTime) ||
                          a.sessionId.localeCompare(b.sessionId)
                      );
                      const myIdx = allInGroup.findIndex((s) => s.sessionId === session.sessionId);
                      const totalCount = allInGroup.length;
                      const pct = 100 / totalCount;
                      leftStyle = `calc(${myIdx * pct}% + 2px)`;
                      widthStyle = `calc(${pct}% - 4px)`;
                    }

                    const theme = getCourseTheme(
                      session.isOverride,
                      session.effectiveStatus === "cancelled",
                      isConflict
                    );

                    const courseDisplayName = getLocalizedCourseName(
                      session.courseName,
                      session.courseCode,
                      locale
                    );

                    const studentCount = enrollmentBySection[session.sectionId];

                    const isActionable =
                      session.effectiveStatus === "scheduled" ||
                      session.effectiveStatus === "ongoing";
                    const isMenuActive = activeMenuId === session.sessionId;
                    const isNearBottom = startIndex >= slots.length - 4;
                    const menuAlignClass = idx === 0 ? "left-0" : "right-0";
                    const menuVerticalClass = isNearBottom ? "bottom-8" : "top-8";

                    return (
                      <div
                        key={session.sessionId}
                        style={{
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          left: leftStyle,
                          width: widthStyle,
                          borderColor: theme.border,
                          backgroundColor: theme.bg,
                          color: theme.textColor,
                        }}
                        className={clsx(
                          "absolute rounded-xl border border-l-4 p-2.5 flex flex-col justify-between transition-all duration-150 group shadow-xs",
                          isMenuActive
                            ? "z-50 overflow-visible shadow-xl"
                            : "z-10 overflow-hidden hover:z-30 hover:shadow-md",
                          theme.isCancelled && "opacity-65"
                        )}
                      >
                        {/* Top Bar: Course Code + Quick Actions (No overlap!) */}
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span
                              style={{ backgroundColor: theme.badgeBg }}
                              className="px-1.5 py-0.5 rounded-md text-white text-[10px] font-extrabold tracking-wide uppercase shrink-0"
                            >
                              {session.courseCode}
                            </span>

                            <div className="flex items-center gap-1 shrink-0">
                              <Link
                                href={`/lecturer/classes/${session.sectionId}`}
                                onClick={(e) => e.stopPropagation()}
                                className="w-6 h-6 flex items-center justify-center rounded-md bg-white/85 hover:bg-white text-slate-700 hover:text-blue-600 border border-slate-200/80 transition-all shadow-2xs"
                                title={t("takeAttendance")}
                              >
                                <PiArrowSquareOut size={13} />
                              </Link>

                              {isActionable && (
                                <div
                                  className="relative shrink-0"
                                  ref={isMenuActive ? menuRef : null}
                                >
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveMenuId(
                                        isMenuActive ? null : session.sessionId
                                      );
                                    }}
                                    className={clsx(
                                      "w-6 h-6 flex items-center justify-center rounded-md border transition-all duration-150 cursor-pointer shadow-2xs",
                                      isMenuActive
                                        ? "bg-[#2b7fff] text-white border-[#2b7fff]"
                                        : "bg-white/90 text-slate-700 border-slate-200 hover:bg-[#2b7fff] hover:text-white hover:border-[#2b7fff]"
                                    )}
                                    title={t("sessionActions")}
                                    aria-label={t("sessionActions")}
                                  >
                                    <PiDotsThreeVertical size={15} />
                                  </button>

                                  {isMenuActive && (
                                    <div
                                      className={clsx(
                                        "absolute z-50 bg-surface-card border border-surface-border rounded-xl shadow-2xl py-1.5 w-48 text-left",
                                        menuAlignClass,
                                        menuVerticalClass
                                      )}
                                    >
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setActiveMenuId(null);
                                          onReschedule(session);
                                        }}
                                        className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs font-semibold text-text-primary hover:bg-surface-card-hover transition-colors cursor-pointer"
                                      >
                                        <PiArrowsClockwise size={16} className="text-blue-500 shrink-0" />
                                        <span>{t("rescheduleSession")}</span>
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setActiveMenuId(null);
                                          onCancel(session);
                                        }}
                                        className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                                      >
                                        <PiXCircle size={16} className="text-red-500 shrink-0" />
                                        <span>{t("cancelSession")}</span>
                                      </button>
                                      <Link
                                        href={`/lecturer/classes/${session.sectionId}`}
                                        onClick={(e) => e.stopPropagation()}
                                        className="flex items-center gap-2.5 w-full px-3.5 py-2 text-xs font-semibold text-amber-500 hover:bg-amber-500/10 transition-colors cursor-pointer"
                                      >
                                        <PiChalkboardTeacher size={16} className="text-amber-500 shrink-0" />
                                        <span>{t("takeAttendance")}</span>
                                      </Link>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Course Name */}
                          <Link
                            href={`/lecturer/classes/${session.sectionId}`}
                            style={{ color: theme.titleColor }}
                            className={clsx(
                              "font-extrabold text-xs leading-snug line-clamp-2 hover:underline block",
                              theme.isCancelled && "line-through"
                            )}
                            title={`${courseDisplayName} (${session.courseCode})`}
                          >
                            {courseDisplayName}
                          </Link>

                          {/* Room & Time Info */}
                          <div
                            style={{ color: theme.textColor }}
                            className="text-[11px] leading-tight space-y-1 mt-1.5 font-semibold"
                          >
                            <p className="flex items-center gap-1 truncate" title={session.roomCode}>
                              <PiMapPinDuotone size={12} className="shrink-0 opacity-85" />
                              <span className="truncate font-bold">
                                {session.roomCode.split("(")[0].trim()}
                              </span>
                            </p>
                            {span >= 3 && (
                              <p className="flex items-center gap-1 font-mono text-[10.5px] font-bold opacity-90">
                                <PiClock size={11} className="shrink-0 opacity-80" />
                                <span>
                                  {session.startTime} – {session.endTime}
                                </span>
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Bottom Row: Status Badge + Student Count Pill (Zero Clipping!) */}
                        <div
                          style={{ borderColor: `${theme.border}30`, color: theme.titleColor }}
                          className="mt-auto pt-1 flex items-center justify-between gap-1 text-[10px] font-bold border-t"
                        >
                          <span
                            className={clsx(
                              "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase whitespace-nowrap",
                              session.effectiveStatus === "completed"
                                ? "bg-emerald-500/15 text-emerald-700 border border-emerald-500/25"
                                : session.effectiveStatus === "ongoing"
                                ? "bg-blue-500 text-white animate-pulse"
                                : session.effectiveStatus === "cancelled"
                                ? "bg-slate-500 text-white"
                                : "bg-blue-500/15 text-blue-700 border border-blue-500/25"
                            )}
                          >
                            <span
                              className={clsx(
                                "w-1.5 h-1.5 rounded-full shrink-0",
                                session.effectiveStatus === "completed"
                                  ? "bg-emerald-600"
                                  : session.effectiveStatus === "ongoing"
                                  ? "bg-white"
                                  : session.effectiveStatus === "cancelled"
                                  ? "bg-white"
                                  : "bg-blue-600"
                              )}
                            />
                            <span>
                              {isConflict
                                ? t("legendConflict")
                                : getStatusLabel(session.effectiveStatus)}
                            </span>
                          </span>

                          {typeof studentCount === "number" && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/90 text-slate-700 border border-slate-200/80 text-[9.5px] font-extrabold shrink-0"
                              title={`${studentCount} ${locale === "vi" ? "sinh viên" : "students"}`}
                            >
                              <PiUsersDuotone size={11} className="text-amber-600 shrink-0" />
                              <span>{studentCount}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Right Column: Time Markers */}
            <div className="bg-surface-bg/30 flex flex-col">
              {slots.map((slot, sIdx) => (
                <div
                  key={`right-${sIdx}`}
                  className={clsx(
                    "px-1 flex items-center justify-center font-mono whitespace-nowrap",
                    slot.isFullHour
                      ? "border-b border-surface-border/40 text-[11px] font-bold text-text-secondary bg-surface-bg/40"
                      : "border-b border-dashed border-surface-border/30 text-[10px] font-medium text-text-muted/70"
                  )}
                  style={{ height: `${SLOT_HEIGHT}px` }}
                >
                  {slot.rightLabel}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
