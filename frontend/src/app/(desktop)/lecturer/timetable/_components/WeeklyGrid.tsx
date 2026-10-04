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
} from "react-icons/pi";
import clsx from "clsx";
import type { TimetableSession } from "@/lib/api/hooks/timetable";

// ── Time Slot Definitions ─────────────────────────────────────────────────────

export interface TimeSlot {
  start: string;
  end: string;
  label: string;
  rightLabel: string;
}

export const STANDARD_SLOTS: TimeSlot[] = [
  { start: "07:30", end: "08:00", label: "07:30 - 08:00", rightLabel: "07:30" },
  { start: "08:00", end: "08:30", label: "08:00 - 08:30", rightLabel: "08:00" },
  { start: "08:30", end: "09:00", label: "08:30 - 09:00", rightLabel: "08:30" },
  { start: "09:00", end: "09:30", label: "09:00 - 09:30", rightLabel: "09:00" },
  { start: "09:30", end: "10:00", label: "09:30 - 10:00", rightLabel: "09:30" },
  { start: "10:00", end: "10:30", label: "10:00 - 10:30", rightLabel: "10:00" },
  { start: "10:30", end: "11:00", label: "10:30 - 11:00", rightLabel: "10:30" },
  { start: "11:00", end: "11:30", label: "11:00 - 11:30", rightLabel: "11:00" },
  { start: "11:30", end: "12:00", label: "11:30 - 12:00", rightLabel: "11:30" },
  { start: "12:00", end: "12:30", label: "12:00 - 12:30", rightLabel: "12:00" },
  { start: "12:30", end: "13:00", label: "12:30 - 13:00", rightLabel: "12:30" },
  { start: "13:00", end: "13:30", label: "13:00 - 13:30", rightLabel: "13:00" },
  { start: "13:30", end: "14:00", label: "13:30 - 14:00", rightLabel: "13:30" },
  { start: "14:00", end: "14:30", label: "14:00 - 14:30", rightLabel: "14:00" },
  { start: "14:30", end: "15:00", label: "14:30 - 15:00", rightLabel: "14:30" },
  { start: "15:00", end: "15:30", label: "15:00 - 15:30", rightLabel: "15:00" },
  { start: "15:30", end: "16:00", label: "15:30 - 16:00", rightLabel: "15:30" },
  { start: "16:00", end: "16:30", label: "16:00 - 16:30", rightLabel: "16:00" },
  { start: "16:30", end: "17:00", label: "16:30 - 17:00", rightLabel: "16:30" },
  { start: "17:00", end: "17:30", label: "17:00 - 17:30", rightLabel: "17:00" },
];

export const EVENING_SLOTS: TimeSlot[] = [
  { start: "17:30", end: "18:00", label: "17:30 - 18:00", rightLabel: "17:30" },
  { start: "18:00", end: "18:30", label: "18:00 - 18:30", rightLabel: "18:00" },
  { start: "18:30", end: "19:00", label: "18:30 - 19:00", rightLabel: "18:30" },
  { start: "19:00", end: "19:30", label: "19:00 - 19:30", rightLabel: "19:00" },
  { start: "19:30", end: "20:00", label: "19:30 - 20:00", rightLabel: "19:30" },
  { start: "20:00", end: "20:30", label: "20:00 - 20:30", rightLabel: "20:00" },
  { start: "20:30", end: "21:00", label: "20:30 - 21:00", rightLabel: "20:30" },
];

export const SLOT_HEIGHT = 46; // px per 30-min slot

const DAYS = [
  { key: "Monday", jsDay: 1, labelKey: "dayShortMon", fullLabelKey: "dayMonday" },
  { key: "Tuesday", jsDay: 2, labelKey: "dayShortTue", fullLabelKey: "dayTuesday" },
  { key: "Wednesday", jsDay: 3, labelKey: "dayShortWed", fullLabelKey: "dayWednesday" },
  { key: "Thursday", jsDay: 4, labelKey: "dayShortThu", fullLabelKey: "dayThursday" },
  { key: "Friday", jsDay: 5, labelKey: "dayShortFri", fullLabelKey: "dayFriday" },
  { key: "Saturday", jsDay: 6, labelKey: "dayShortSat", fullLabelKey: "daySaturday" },
  { key: "Sunday", jsDay: 0, labelKey: "dayShortSun", fullLabelKey: "daySunday" },
];

// Helper to convert "HH:mm" to minutes from 00:00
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

// Exact Regular Blue (#2b7fff) requested by user
const REGULAR_THEME: ThemeConfig = {
  border: "#2b7fff",
  bg: "#ebf3ff",
  titleColor: "#0a2540",
  textColor: "#123962",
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
  border: "#cbd5e1",
  bg: "#f8fafc",
  titleColor: "#64748b",
  textColor: "#64748b",
  badgeBg: "#94a3b8",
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
  lecturerName?: string;
}

export function WeeklyGrid({
  sessions,
  weekStart,
  showEvening = false,
  onPrevWeek,
  onNextWeek,
  onReschedule,
  onCancel,
  lecturerName,
}: WeeklyGridProps) {
  const t = useTranslations("Lecturer.Timetable");
  const locale = useLocale();
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close action menu on outside click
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

  // Check if any session exists in the evening
  const hasEveningSession = useMemo(() => {
    return sessions.some((s) => timeToMinutes(s.endTime) > timeToMinutes("17:30"));
  }, [sessions]);

  // Determine active slots
  const slots = useMemo(() => {
    if (showEvening || hasEveningSession) {
      return [...STANDARD_SLOTS, ...EVENING_SLOTS];
    }
    return STANDARD_SLOTS;
  }, [showEvening, hasEveningSession]);

  const baseMinutes = timeToMinutes(slots[0]?.start || "07:30");
  const totalHeight = slots.length * SLOT_HEIGHT;
  const today = new Date();

  // Group sessions by date string (YYYY-MM-DD)
  const sessionsByDate = useMemo(() => {
    const map = new Map<string, TimetableSession[]>();
    for (const s of sessions) {
      const list = map.get(s.sessionDate) ?? [];
      list.push(s);
      map.set(s.sessionDate, list);
    }
    return map;
  }, [sessions]);

  return (
    <div className="w-full bg-surface-card border border-surface-border rounded-2xl shadow-sm overflow-hidden flex flex-col">
      {/* ── Table Horizontal Scroll Container ── */}
      <div className="overflow-x-auto min-w-full">
        <div className="min-w-[1020px] select-none">
          {/* ── Table Header Row ── */}
          <div className="grid grid-cols-[90px_repeat(7,1fr)_60px] border-b border-surface-border bg-surface-bg/80 sticky top-0 z-20">
            {/* Left Nav Header Cell */}
            <div className="h-14 border-r border-surface-border flex items-center justify-center">
              {onPrevWeek && (
                <button
                  onClick={onPrevWeek}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-surface-card border border-surface-border text-text-secondary hover:text-text-primary hover:bg-surface-card-hover transition-colors shadow-sm"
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
              const isCurrDay = isSameDay(dayDate, today);
              const dayNum = String(dayDate.getUTCDate()).padStart(2, "0");
              const monthNum = String(dayDate.getUTCMonth() + 1).padStart(2, "0");

              return (
                <div
                  key={day.key}
                  className={clsx(
                    "h-14 border-r border-surface-border px-2 flex flex-col items-center justify-center text-center transition-colors",
                    isCurrDay
                      ? "bg-amber-500/10 border-b-2 border-b-amber-500"
                      : "bg-surface-bg/50"
                  )}
                >
                  <span
                    className={clsx(
                      "text-xs font-bold uppercase tracking-wider",
                      isCurrDay ? "text-amber-500" : "text-text-primary"
                    )}
                  >
                    {t(day.labelKey as any)} ({dayNum}/{monthNum})
                  </span>
                  {isCurrDay && (
                    <span className="text-[10px] font-extrabold text-amber-500 uppercase mt-0.5">
                      {t("thisWeek")}
                    </span>
                  )}
                </div>
              );
            })}

            {/* Right Nav Header Cell */}
            <div className="h-14 flex items-center justify-center">
              {onNextWeek && (
                <button
                  onClick={onNextWeek}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-surface-card border border-surface-border text-text-secondary hover:text-text-primary hover:bg-surface-card-hover transition-colors shadow-sm"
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
            className="grid grid-cols-[90px_repeat(7,1fr)_60px] relative"
            style={{ height: `${totalHeight}px` }}
          >
            {/* Left Column: Time Interval Labels */}
            <div className="border-r border-surface-border bg-surface-bg/30 flex flex-col">
              {slots.map((slot, sIdx) => (
                <div
                  key={`left-${sIdx}`}
                  className="border-b border-surface-border/50 text-[11px] font-semibold text-text-muted flex items-center justify-center px-1 text-center whitespace-nowrap"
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
              const isCurrDay = isSameDay(dayDate, today);

              return (
                <div
                  key={day.key}
                  className={clsx(
                    "relative border-r border-surface-border/50 h-full",
                    isCurrDay && "bg-amber-500/[0.02]"
                  )}
                >
                  {/* Background slot grid lines */}
                  {slots.map((_, sIdx) => (
                    <div
                      key={`bg-${sIdx}`}
                      className="border-b border-surface-border/50 w-full"
                      style={{ height: `${SLOT_HEIGHT}px` }}
                    />
                  ))}

                  {/* Render Session Cards on top of background lines */}
                  {daySessions.map((session) => {
                    const startMin = timeToMinutes(session.startTime);
                    const endMin = timeToMinutes(session.endTime);

                    // Compute start and end indices
                    let startIndex = Math.max(0, Math.floor((startMin - baseMinutes) / 30));
                    let endIndex = Math.min(slots.length, Math.ceil((endMin - baseMinutes) / 30));
                    if (endIndex <= startIndex) endIndex = startIndex + 1;
                    const span = endIndex - startIndex;

                    const topPx = startIndex * SLOT_HEIGHT + 2;
                    const heightPx = Math.max(span * SLOT_HEIGHT - 4, 38);

                    // Check for overlap / time conflict with other sessions in the same day
                    const overlapping = daySessions.filter((other) => {
                      if (other.sessionId === session.sessionId) return false;
                      const oStart = timeToMinutes(other.startTime);
                      const oEnd = timeToMinutes(other.endTime);
                      return !(endMin <= oStart || oEnd <= startMin);
                    });

                    const isConflict = overlapping.length > 0;
                    let leftStyle = "3px";
                    let widthStyle = "calc(100% - 6px)";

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

                    const isActionable =
                      session.effectiveStatus === "scheduled" ||
                      session.effectiveStatus === "ongoing";
                    const isMenuActive = activeMenuId === session.sessionId;
                    const isNearBottom = startIndex >= slots.length - 4;
                    const menuAlignClass =
                      idx === 0 ? "left-0" : idx >= 4 ? "right-0" : "right-0";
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
                          "absolute rounded-xl border-2 p-2.5 flex flex-col justify-between transition-shadow duration-150 group shadow-sm",
                          isMenuActive
                            ? "z-50 overflow-visible shadow-xl"
                            : "z-10 overflow-hidden hover:z-30 hover:shadow-lg",
                          theme.isCancelled && "opacity-60 line-through"
                        )}
                      >
                        {/* Header: Course Name & Code + Action Menu */}
                        <div className="flex items-start justify-between gap-1">
                          <div className="min-w-0 flex-1">
                            <h4
                              style={{ color: theme.titleColor }}
                              className="font-extrabold text-[12px] sm:text-[13px] leading-snug break-words"
                              title={`${courseDisplayName} (${session.courseCode})`}
                            >
                              {courseDisplayName}{" "}
                              <span className="font-bold opacity-85">({session.courseCode})</span>
                            </h4>
                          </div>

                          {/* Action Menu ⋮ Button - Prominent & Standout */}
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
                                  "w-7 h-7 flex items-center justify-center rounded-lg border transition-all duration-150 cursor-pointer shadow-sm",
                                  isMenuActive
                                    ? "bg-[#2b7fff] text-white border-[#2b7fff] shadow-md ring-2 ring-[#2b7fff]/30 scale-105"
                                    : "bg-white text-[#2b7fff] border-[#2b7fff]/40 hover:bg-[#2b7fff] hover:text-white hover:border-[#2b7fff] hover:shadow hover:scale-105 active:scale-95"
                                )}
                                title={t("sessionActions")}
                                aria-label={t("sessionActions")}
                              >
                                <PiDotsThreeVertical size={18} />
                              </button>

                              {/* Dropdown Menu - Unclipped with z-50 elevation */}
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

                        {/* Details List (Group, Room, Lecturer) matching screenshot */}
                        <div
                          style={{ color: theme.textColor }}
                          className="text-[11px] leading-snug space-y-0.5 mt-1 font-medium"
                        >
                          <p className="break-words">
                            <span className="font-bold opacity-80">{t("groupLabel")}:</span> 01
                          </p>
                          <p
                            className="break-words"
                            title={`${session.roomCode} ${
                              session.building ? `- ${session.building}` : ""
                            }`}
                          >
                            <span className="font-bold opacity-80">{t("roomLabel")}:</span>{" "}
                            {session.roomCode}
                            {session.building ? `.${session.building}` : ""}
                          </p>
                          <p
                            className="break-words"
                            title={lecturerName || "Giảng viên"}
                          >
                            <span className="font-bold opacity-80">{t("lecturerLabel")}:</span>{" "}
                            {lecturerName || "Giảng viên"}
                          </p>
                        </div>

                        {/* Bottom Row: Time Span & Status Badges */}
                        <div
                          style={{ borderColor: `${theme.border}40`, color: theme.titleColor }}
                          className="mt-auto pt-1 flex items-center justify-between gap-1 text-[11px] font-bold border-t"
                        >
                          <span className="flex items-center gap-1 shrink-0">
                            <PiClock size={12} className="opacity-80" />
                            {session.startTime} → {session.endTime}
                          </span>

                          <div className="flex items-center gap-1 shrink-0">
                            {isConflict && (
                              <span
                                style={{ backgroundColor: CONFLICT_THEME.badgeBg }}
                                className="px-1.5 py-0.5 rounded text-white text-[9px] font-extrabold uppercase shadow-sm"
                              >
                                {t("legendConflict")}
                              </span>
                            )}
                            {session.effectiveStatus === "cancelled" && (
                              <span
                                style={{ backgroundColor: CANCELLED_THEME.badgeBg }}
                                className="px-1.5 py-0.5 rounded text-white text-[9px] font-extrabold uppercase shadow-sm"
                              >
                                {t("statusCancelled")}
                              </span>
                            )}
                          </div>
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
                  className="border-b border-surface-border/50 text-[11px] font-semibold text-text-muted flex items-center justify-center px-1 text-center whitespace-nowrap"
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
