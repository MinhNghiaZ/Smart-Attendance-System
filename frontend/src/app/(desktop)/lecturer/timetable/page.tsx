"use client";
import { useState, useMemo, useCallback, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import clsx from "clsx";
import {
  PiCalendarBlank,
  PiCalendarPlus,
  PiArrowCounterClockwise,
  PiCaretLeft,
  PiCaretRight,
  PiMapPinDuotone,
  PiClockDuotone,
} from "react-icons/pi";
import {
  useLecturerSchedules,
  useLecturerWeeklySessions,
  useRoomOptions,
  useRescheduleSession,
  useCancelSession,
  useCreateMakeUpSession,
} from "@/lib/api/hooks/timetable";
import type { TimetableSession } from "@/lib/api/hooks/timetable";
import { useSemesters } from "@/lib/api/hooks/academic";
import { WeeklyGrid } from "./_components/WeeklyGrid";
import {
  RescheduleModal,
  CancelModal,
  MakeUpModal,
} from "./_components/TimetableModals";

// ── Week helpers ──────────────────────────────────────────────────────────────

function getVietnamNow(): Date {
  return new Date(Date.now() + 7 * 60 * 60 * 1000);
}

function getMondayOfWeek(d: Date): Date {
  const r = new Date(d);
  r.setUTCHours(0, 0, 0, 0);
  const day = r.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  r.setUTCDate(r.getUTCDate() + diff);
  return r;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

/**
 * If a semester starts on a Sunday (e.g. 2026-02-01), the first teaching Monday
 * is the following day (2026-02-02) rather than 6 days prior in the previous month.
 */
function getFirstTeachingMonday(startDateStr?: string): Date {
  let start = startDateStr
    ? new Date(startDateStr.slice(0, 10) + "T00:00:00Z")
    : getVietnamNow();
  if (isNaN(start.getTime())) start = getVietnamNow();
  if (start.getUTCDay() === 0) {
    return addDays(start, 1);
  }
  return getMondayOfWeek(start);
}

function fmtDateShort(d: Date): string {
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

interface SemesterWeekOption {
  weekNumber: number;
  mondayStr: string;
  label: string;
}

function generateSemesterWeeks(
  startDateStr?: string,
  endDateStr?: string,
  locale = "vi"
): SemesterWeekOption[] {
  let start = startDateStr
    ? new Date(startDateStr.slice(0, 10) + "T00:00:00Z")
    : getVietnamNow();
  if (isNaN(start.getTime())) start = getVietnamNow();

  let end = endDateStr
    ? new Date(endDateStr.slice(0, 10) + "T00:00:00Z")
    : new Date(start.getTime() + 140 * 24 * 60 * 60 * 1000);
  if (isNaN(end.getTime())) {
    end = new Date(start.getTime() + 140 * 24 * 60 * 60 * 1000);
  }

  const startMonday = getFirstTeachingMonday(startDateStr);
  const weeks: SemesterWeekOption[] = [];
  const curr = new Date(startMonday);
  let weekNum = 1;
  const todayMondayStr = getMondayOfWeek(getVietnamNow()).toISOString().slice(0, 10);

  while (curr <= end && weekNum <= 52) {
    const sunday = new Date(curr);
    sunday.setUTCDate(curr.getUTCDate() + 6);
    const currStr = curr.toISOString().slice(0, 10);
    const isThisWeek = currStr === todayMondayStr;

    weeks.push({
      weekNumber: weekNum,
      mondayStr: currStr,
      label:
        locale === "vi"
          ? `Tuần ${weekNum} [${fmtDateShort(curr)} – ${fmtDateShort(sunday)}]${
              isThisWeek ? " • Hiện tại" : ""
            }`
          : `Week ${weekNum} [${fmtDateShort(curr)} – ${fmtDateShort(sunday)}]${
              isThisWeek ? " • Current" : ""
            }`,
    });

    curr.setUTCDate(curr.getUTCDate() + 7);
    weekNum++;
  }

  return weeks;
}

// ── Main Timetable Page ───────────────────────────────────────────────────────

export default function TimetablePage() {
  const t = useTranslations("Lecturer.Timetable");
  const tClass = useTranslations("Admin.ClassDetails");
  const locale = useLocale();
  const { data: semestersData } = useSemesters();
  const semesters = semestersData?.data || [];

  // View state
  const [filterCourse, setFilterCourse] = useState("all");
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>("");

  // Always default to the current week containing Today (highlighted day)
  const [currentMonday, setCurrentMonday] = useState<Date>(() =>
    getMondayOfWeek(getVietnamNow())
  );
  const weekStartStr = currentMonday.toISOString().slice(0, 10);

  // Modal state
  const [rescheduleSession, setRescheduleSession] =
    useState<TimetableSession | null>(null);
  const [cancelSession, setCancelSession] = useState<TimetableSession | null>(
    null
  );
  const [showMakeup, setShowMakeup] = useState(false);

  // Fetch all recurring schedules of this lecturer
  const { data: allSchedules = [], isLoading: schedulesLoading } =
    useLecturerSchedules();

  // Smart Semester Initialization: prefer the semester where the lecturer actually has schedules
  useEffect(() => {
    if (!selectedSemesterId && semesters.length > 0 && !schedulesLoading) {
      const activeSem = semesters.find((s) => s.isActive);
      const hasSchedulesInActive =
        activeSem &&
        allSchedules.some((sch) => sch.semesterName === activeSem.semesterName);

      if (hasSchedulesInActive && activeSem) {
        setSelectedSemesterId(activeSem.semesterId);
        return;
      }

      if (allSchedules.length > 0) {
        const matchedSem = semesters.find(
          (s) => s.semesterName === allSchedules[0].semesterName
        );
        if (matchedSem) {
          setSelectedSemesterId(matchedSem.semesterId);
          return;
        }
      }

      setSelectedSemesterId((activeSem || semesters[0]).semesterId);
    }
  }, [semesters, allSchedules, schedulesLoading, selectedSemesterId]);

  const selectedSemester = useMemo(
    () =>
      semesters.find((s) => s.semesterId === selectedSemesterId) || semesters[0],
    [semesters, selectedSemesterId]
  );

  // Schedules scoped to the selected semester
  const schedules = useMemo(() => {
    if (!selectedSemester) return allSchedules;
    const filtered = allSchedules.filter(
      (s) => s.semesterName === selectedSemester.semesterName
    );
    return filtered.length > 0 ? filtered : allSchedules;
  }, [allSchedules, selectedSemester]);

  // Map sectionId -> enrollmentCount for session cards
  const enrollmentBySection = useMemo(() => {
    const map: Record<string, number> = {};
    for (const sch of allSchedules) {
      if (sch.sectionId && typeof sch.enrollmentCount === "number") {
        map[sch.sectionId] = sch.enrollmentCount;
      }
    }
    return map;
  }, [allSchedules]);

  // Fetch weekly sessions for the current week & semester
  const { data: sessions = [], isLoading: sessionsLoading } =
    useLecturerWeeklySessions(weekStartStr, selectedSemesterId || undefined);
  const { data: rooms = [] } = useRoomOptions();

  // Mutations
  const rescheduleMutation = useRescheduleSession();
  const cancelMutation = useCancelSession();
  const makeupMutation = useCreateMakeUpSession();

  // Distinct courses for filter dropdown
  const uniqueCourses = useMemo(() => {
    const set = new Set<string>();
    for (const s of schedules) {
      if (s.courseCode) set.add(s.courseCode);
    }
    for (const sess of sessions) {
      if (sess.courseCode) set.add(sess.courseCode);
    }
    return Array.from(set);
  }, [schedules, sessions]);

  const semesterWeeks = useMemo(() => {
    const list = generateSemesterWeeks(
      selectedSemester?.semesterStartDate || schedules[0]?.startDate,
      selectedSemester?.semesterEndDate || schedules[0]?.endDate,
      locale
    );
    const todayMondayStr = getMondayOfWeek(getVietnamNow())
      .toISOString()
      .slice(0, 10);
    const exists = list.some((w) => w.mondayStr === weekStartStr);
    if (!exists && weekStartStr) {
      const sunday = addDays(currentMonday, 6);
      const isThisWeek = weekStartStr === todayMondayStr;
      list.unshift({
        weekNumber: 0,
        mondayStr: weekStartStr,
        label:
          locale === "vi"
            ? `Tuần [${fmtDateShort(currentMonday)} – ${fmtDateShort(sunday)}]${
                isThisWeek ? " • Hiện tại" : ""
              }`
            : `Week [${fmtDateShort(currentMonday)} – ${fmtDateShort(sunday)}]${
                isThisWeek ? " • Current" : ""
              }`,
      });
    }
    return list;
  }, [selectedSemester, schedules, weekStartStr, currentMonday, locale]);

  // Filtered sessions
  const filteredSessions = useMemo(() => {
    if (filterCourse === "all") return sessions;
    return sessions.filter((s) => s.courseCode === filterCourse);
  }, [sessions, filterCourse]);

  // Week navigation callbacks
  const prevWeek = useCallback(() => {
    setCurrentMonday((m) => addDays(m, -7));
  }, []);

  const nextWeek = useCallback(() => {
    setCurrentMonday((m) => addDays(m, 7));
  }, []);

  const goToday = useCallback(() => {
    setCurrentMonday(getMondayOfWeek(getVietnamNow()));
  }, []);

  const goFirstSemesterWeek = useCallback(() => {
    const startStr =
      selectedSemester?.semesterStartDate || schedules[0]?.startDate;
    if (startStr) {
      setCurrentMonday(getFirstTeachingMonday(startStr));
    }
  }, [selectedSemester, schedules]);

  // Mutation Handlers
  const handleReschedule = useCallback(
    (dto: Parameters<typeof rescheduleMutation.mutate>[0]["dto"]) => {
      if (!rescheduleSession) return;
      rescheduleMutation.mutate(
        { sessionId: rescheduleSession.sessionId, dto },
        {
          onSuccess: () => {
            toast.success(t("rescheduleSuccess"));
            setRescheduleSession(null);
          },
          onError: (err: any) => {
            toast.error(err?.response?.data?.message ?? "Error");
          },
        }
      );
    },
    [rescheduleSession, rescheduleMutation, t]
  );

  const handleCancel = useCallback(
    (dto: Parameters<typeof cancelMutation.mutate>[0]["dto"]) => {
      if (!cancelSession) return;
      cancelMutation.mutate(
        { sessionId: cancelSession.sessionId, dto },
        {
          onSuccess: () => {
            toast.success(t("cancelSuccess"));
            setCancelSession(null);
          },
          onError: (err: any) => {
            toast.error(err?.response?.data?.message ?? "Error");
          },
        }
      );
    },
    [cancelSession, cancelMutation, t]
  );

  const handleMakeup = useCallback(
    (dto: Parameters<typeof makeupMutation.mutate>[0]) => {
      makeupMutation.mutate(dto, {
        onSuccess: () => {
          toast.success(t("makeupSuccess"));
          setShowMakeup(false);
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message ?? "Error");
        },
      });
    },
    [makeupMutation, t]
  );

  const isLoading = sessionsLoading || schedulesLoading;

  return (
    <div className="h-full max-w-[1600px] mx-auto w-full flex flex-col gap-2 overflow-hidden">
      <Toaster position="top-right" />

      {/* ── Row 1: Single-Line Compact Header & Recurring Schedule Pills ── */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <h1 className="text-lg sm:text-xl font-heading font-extrabold text-text-primary tracking-tight whitespace-nowrap">
            {t("title")}
          </h1>
          {selectedSemester && (
            <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 whitespace-nowrap">
              {selectedSemester.semesterName}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 whitespace-nowrap">
            {filteredSessions.length}{" "}
            {locale === "vi" ? "buổi dạy trong tuần" : "sessions this week"}
          </span>

          {/* Recurring Schedule Pills Inline */}
          {schedules.length > 0 && (
            <div className="hidden lg:flex items-center gap-1.5 pl-1.5 border-l border-surface-border">
              {schedules.map((sch) => {
                const dayLabel =
                  tClass(`day_${sch.dayOfWeek}` as any) || sch.dayOfWeek;
                const shortRoom = sch.roomCode.split("(")[0].trim();
                return (
                  <Link
                    key={sch.scheduleId}
                    href={`/lecturer/classes/${sch.sectionId}`}
                    title={`${sch.courseCode} • ${dayLabel} (${sch.startTime}–${sch.endTime}) • ${sch.roomCode}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-surface-card border border-surface-border hover:border-amber-500/40 hover:bg-surface-card-hover transition-all shadow-2xs whitespace-nowrap"
                  >
                    <span className="font-extrabold text-amber-600 dark:text-amber-400">
                      {sch.courseCode}
                    </span>
                    <span className="opacity-40">•</span>
                    <span className="text-text-secondary">{dayLabel}</span>
                    <span className="font-mono text-text-muted">
                      ({sch.startTime}–{sch.endTime})
                    </span>
                    <span className="opacity-40">•</span>
                    <span className="inline-flex items-center gap-0.5 font-bold text-text-primary">
                      <PiMapPinDuotone size={11} className="text-emerald-500 shrink-0" />
                      {shortRoom}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Primary Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={goToday}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-card border border-surface-border hover:border-amber-500/40 text-text-secondary hover:text-amber-600 text-xs font-bold transition-all cursor-pointer h-8 whitespace-nowrap"
            title={t("thisWeek")}
          >
            <PiArrowCounterClockwise size={15} />
            <span>{t("thisWeek")}</span>
          </button>

          <button
            onClick={() => setShowMakeup(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white font-bold text-xs shadow-2xs hover:shadow-sm transition-all cursor-pointer h-8 whitespace-nowrap"
          >
            <PiCalendarPlus size={16} />
            <span>{t("createMakeup")}</span>
          </button>
        </div>
      </div>

      {/* ── Row 2: Compact Single-Line Calendar Toolbar ── */}
      <div className="bg-surface-card border border-surface-border rounded-xl px-3 py-1.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Semester + Course + Week Selector */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Semester Dropdown */}
          <select
            value={selectedSemesterId}
            onChange={(e) => setSelectedSemesterId(e.target.value)}
            className="px-2.5 py-1 bg-surface-bg border border-surface-border rounded-lg text-xs font-bold text-text-primary focus:outline-none focus:border-amber-500 cursor-pointer h-8"
          >
            {semesters.length > 0 ? (
              semesters.map((sem) => (
                <option key={sem.semesterId} value={sem.semesterId}>
                  {sem.semesterName}
                </option>
              ))
            ) : (
              <option value="">{schedules[0]?.semesterName || "—"}</option>
            )}
          </select>

          {/* Course Filter */}
          <select
            value={filterCourse}
            onChange={(e) => setFilterCourse(e.target.value)}
            className="px-2.5 py-1 bg-surface-bg border border-surface-border rounded-lg text-xs font-semibold text-text-primary focus:outline-none focus:border-amber-500 cursor-pointer h-8"
          >
            <option value="all">{t("allSections")}</option>
            {uniqueCourses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Unified Week Stepper + Select */}
          <div className="flex items-center bg-surface-bg border border-surface-border rounded-lg p-0.5 h-8">
            <button
              type="button"
              onClick={prevWeek}
              className="p-1 rounded-md text-text-muted hover:text-amber-600 hover:bg-surface-card transition-colors cursor-pointer"
              title={t("prevWeek")}
            >
              <PiCaretLeft size={14} />
            </button>
            <select
              value={weekStartStr}
              onChange={(e) => setCurrentMonday(new Date(e.target.value))}
              className="px-1.5 py-0.5 bg-transparent border-none text-xs font-semibold text-text-primary focus:outline-none cursor-pointer min-w-[215px] sm:min-w-[250px]"
            >
              {semesterWeeks.map((w) => (
                <option
                  key={w.mondayStr}
                  value={w.mondayStr}
                  className="bg-surface-card text-text-primary"
                >
                  {w.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={nextWeek}
              className="p-1 rounded-md text-text-muted hover:text-amber-600 hover:bg-surface-card transition-colors cursor-pointer"
              title={t("nextWeek")}
            >
              <PiCaretRight size={14} />
            </button>
          </div>
        </div>

        {/* Right: Color Legend */}
        <div className="flex items-center gap-3 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-text-secondary">
            <span className="w-2.5 h-2.5 rounded-2xs bg-[#2b7fff] inline-block shrink-0" />
            <span>{t("legendRegular")}</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold text-text-secondary">
            <span className="w-2.5 h-2.5 rounded-2xs bg-[#9333ea] inline-block shrink-0" />
            <span>{t("legendMakeup")}</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold text-text-secondary">
            <span className="w-2.5 h-2.5 rounded-2xs bg-[#d97706] inline-block shrink-0" />
            <span>{t("legendConflict")}</span>
          </div>
        </div>
      </div>

      {/* ── Helpful Info Banner when current week has 0 concrete sessions ── */}
      {!isLoading && filteredSessions.length === 0 && (
        <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
            <PiClockDuotone size={16} className="text-amber-500 shrink-0" />
            <span>
              {t("noSessions")} ({fmtDateShort(currentMonday)} –{" "}
              {fmtDateShort(addDays(currentMonday, 6))})
            </span>
          </div>
          {semesterWeeks.length > 0 &&
            weekStartStr !== semesterWeeks[0].mondayStr && (
              <button
                type="button"
                onClick={goFirstSemesterWeek}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
              >
                <PiCalendarBlank size={13} />
                <span>
                  {locale === "vi"
                    ? "Chuyển đến Tuần 1 của học kỳ"
                    : "Jump to Week 1 of semester"}
                </span>
              </button>
            )}
        </div>
      )}

      {/* ── Main Timetable Grid (Internal Scroll Only) ── */}
      <div className="flex-1 min-h-0 flex flex-col">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center bg-surface-card border border-surface-border rounded-2xl">
            <div className="animate-spin w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full" />
          </div>
        ) : (
          <WeeklyGrid
            sessions={filteredSessions}
            weekStart={currentMonday}
            onPrevWeek={prevWeek}
            onNextWeek={nextWeek}
            onReschedule={setRescheduleSession}
            onCancel={setCancelSession}
            enrollmentBySection={enrollmentBySection}
          />
        )}
      </div>

      {/* ── Modals ── */}
      {rescheduleSession && (
        <RescheduleModal
          session={rescheduleSession}
          rooms={rooms}
          onConfirm={handleReschedule}
          onClose={() => setRescheduleSession(null)}
          isPending={rescheduleMutation.isPending}
        />
      )}
      {cancelSession && (
        <CancelModal
          session={cancelSession}
          onConfirm={handleCancel}
          onClose={() => setCancelSession(null)}
          isPending={cancelMutation.isPending}
        />
      )}
      {showMakeup && (
        <MakeUpModal
          sections={schedules}
          rooms={rooms}
          onConfirm={handleMakeup}
          onClose={() => setShowMakeup(false)}
          isPending={makeupMutation.isPending}
        />
      )}
    </div>
  );
}
