"use client";
import { useState, useMemo, useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";
import toast, { Toaster } from "react-hot-toast";
import {
  PiGear,
  PiCalendarPlus,
  PiClock,
  PiArrowCounterClockwise,
} from "react-icons/pi";
import clsx from "clsx";
import {
  useLecturerSchedules,
  useLecturerWeeklySessions,
  useRoomOptions,
  useRescheduleSession,
  useCancelSession,
  useCreateMakeUpSession,
} from "@/lib/api/hooks/timetable";
import type { TimetableSession } from "@/lib/api/hooks/timetable";
import { useCurrentUser } from "@/lib/api/hooks/auth";
import { WeeklyGrid } from "./_components/WeeklyGrid";
import {
  RescheduleModal,
  CancelModal,
  MakeUpModal,
} from "./_components/TimetableModals";

// ── Week helpers ──────────────────────────────────────────────────────────────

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
  endDateStr?: string
): SemesterWeekOption[] {
  let start = startDateStr ? new Date(startDateStr + "T00:00:00Z") : new Date();
  if (isNaN(start.getTime())) start = new Date();

  let end = endDateStr
    ? new Date(endDateStr + "T00:00:00Z")
    : new Date(start.getTime() + 140 * 24 * 60 * 60 * 1000);
  if (isNaN(end.getTime())) {
    end = new Date(start.getTime() + 140 * 24 * 60 * 60 * 1000);
  }

  const startMonday = getMondayOfWeek(start);
  const weeks: SemesterWeekOption[] = [];
  const curr = new Date(startMonday);
  let weekNum = 1;
  const todayMondayStr = getMondayOfWeek(new Date()).toISOString().slice(0, 10);

  while (curr <= end && weekNum <= 25) {
    const sunday = new Date(curr);
    sunday.setUTCDate(curr.getUTCDate() + 6);
    const currStr = curr.toISOString().slice(0, 10);
    const isThisWeek = currStr === todayMondayStr;

    weeks.push({
      weekNumber: weekNum,
      mondayStr: currStr,
      label: `Tuần ${weekNum} [từ ngày ${fmtDateShort(curr)} đến ngày ${fmtDateShort(sunday)}]${isThisWeek ? " — (Tuần hiện tại)" : ""}`,
    });

    curr.setUTCDate(curr.getUTCDate() + 7);
    weekNum++;
  }

  return weeks;
}

// ── Main Timetable Page ───────────────────────────────────────────────────────

export default function TimetablePage() {
  const t = useTranslations("Lecturer.Timetable");
  const { data: user } = useCurrentUser();

  // View state
  const [showEvening, setShowEvening] = useState(true);
  const [filterCourse, setFilterCourse] = useState("all");

  // Current Monday state - always auto-initialized to current week
  const [currentMonday, setCurrentMonday] = useState<Date>(() =>
    getMondayOfWeek(new Date())
  );
  const weekStartStr = currentMonday.toISOString().slice(0, 10);

  // Auto-jump to current week on mount whenever entering this page
  useEffect(() => {
    setCurrentMonday(getMondayOfWeek(new Date()));
  }, []);

  // Modal state
  const [rescheduleSession, setRescheduleSession] =
    useState<TimetableSession | null>(null);
  const [cancelSession, setCancelSession] = useState<TimetableSession | null>(
    null
  );
  const [showMakeup, setShowMakeup] = useState(false);

  // Data fetching
  const { data: sessions = [], isLoading: sessionsLoading } =
    useLecturerWeeklySessions(weekStartStr);
  const { data: schedules = [], isLoading: schedulesLoading } =
    useLecturerSchedules();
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

  // Semester information and week list generator
  const activeSemesterName =
    schedules[0]?.semesterName || "Semester 1 - School year 2026 - 2027";

  const semesterWeeks = useMemo(() => {
    const list = generateSemesterWeeks(
      schedules[0]?.startDate,
      schedules[0]?.endDate
    );
    const todayMondayStr = getMondayOfWeek(new Date()).toISOString().slice(0, 10);
    // If currentMonday is not in list, add it dynamically
    const exists = list.some((w) => w.mondayStr === weekStartStr);
    if (!exists && weekStartStr) {
      const sunday = addDays(currentMonday, 6);
      const isThisWeek = weekStartStr === todayMondayStr;
      list.unshift({
        weekNumber: 0,
        mondayStr: weekStartStr,
        label: `Tuần [từ ${fmtDateShort(currentMonday)} đến ${fmtDateShort(sunday)}]${isThisWeek ? " — (Tuần hiện tại)" : ""}`,
      });
    }
    return list;
  }, [schedules, weekStartStr, currentMonday]);

  // Filtered sessions
  const filteredSessions = useMemo(() => {
    if (filterCourse === "all") return sessions;
    return sessions.filter((s) => s.courseCode === filterCourse);
  }, [sessions, filterCourse]);

  // Week navigation callbacks
  const prevWeek = useCallback(() => {
    setCurrentMonday((m) => {
      const r = new Date(m);
      r.setUTCDate(r.getUTCDate() - 7);
      return r;
    });
  }, []);

  const nextWeek = useCallback(() => {
    setCurrentMonday((m) => {
      const r = new Date(m);
      r.setUTCDate(r.getUTCDate() + 7);
      return r;
    });
  }, []);

  const goToday = useCallback(() => {
    setCurrentMonday(getMondayOfWeek(new Date()));
  }, []);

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
    <div className="space-y-5 max-w-[1500px] mx-auto w-full pb-10">
      <Toaster position="top-right" />

      {/* ── Top Weekly Schedule Container Card (Matching Screenshot) ── */}
      <div className="bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        {/* Title Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-surface-border pb-3">
          <div className="flex items-center gap-2.5 text-text-primary font-bold text-sm sm:text-base uppercase tracking-wider">
            <PiGear size={20} className="text-amber-500" />
            <span>{t("weeklySchedule")}</span>
          </div>
        </div>

        {/* Filter Controls Row 1: Selectors */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
            {/* Semester Dropdown */}
            <div className="min-w-[200px]">
              <select
                disabled
                value={activeSemesterName}
                className="w-full px-3 py-2 bg-surface-bg border border-surface-border rounded-xl text-xs sm:text-sm font-semibold text-text-primary focus:outline-none focus:border-amber-500 cursor-default"
              >
                <option value={activeSemesterName}>{activeSemesterName}</option>
              </select>
            </div>

            {/* Schedule Type / Course Filter */}
            <div className="min-w-[170px]">
              <select
                value={filterCourse}
                onChange={(e) => setFilterCourse(e.target.value)}
                className="w-full px-3 py-2 bg-surface-bg border border-surface-border rounded-xl text-xs sm:text-sm font-semibold text-text-primary focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="all">{t("personalSchedule")}</option>
                {uniqueCourses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Week Selector Dropdown */}
            <div className="min-w-[260px] sm:min-w-[320px]">
              <select
                value={weekStartStr}
                onChange={(e) => setCurrentMonday(new Date(e.target.value))}
                className="w-full px-3 py-2 bg-surface-bg border border-surface-border rounded-xl text-xs sm:text-sm font-semibold text-text-primary focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                {semesterWeeks.map((w) => (
                  <option key={w.mondayStr} value={w.mondayStr}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Controls Right: Create Make-up, Evening Checkbox, Legends */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {/* Create Make-up Button */}
            <button
              onClick={() => setShowMakeup(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 text-white font-bold text-xs sm:text-sm shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer"
            >
              <PiCalendarPlus size={16} />
              <span>{t("createMakeup")}</span>
            </button>

            {/* Today Button */}
            <button
              onClick={goToday}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 text-xs font-bold hover:bg-amber-500/25 transition-colors cursor-pointer"
              title={t("thisWeek")}
            >
              <PiArrowCounterClockwise size={14} />
              <span className="hidden sm:inline">{t("thisWeek")}</span>
            </button>
          </div>
        </div>

        {/* Legend and Options Bar (Matching Screenshot) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-border/50 text-xs">
          {/* Evening schedule toggle */}
          <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-text-secondary hover:text-text-primary transition-colors">
            <input
              type="checkbox"
              checked={showEvening}
              onChange={(e) => setShowEvening(e.target.checked)}
              className="w-4 h-4 rounded border-surface-border text-amber-500 focus:ring-amber-400 cursor-pointer"
            />
            <span>{t("eveningSchedule")}</span>
          </label>

          {/* Color Legend (Purple = Dạy bù, Yellow = Trùng lịch, Blue = Chính khóa) */}
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-text-muted font-medium">Chú thích:</span>
            <div className="flex items-center gap-1.5 font-semibold text-text-secondary">
              <span
                style={{ backgroundColor: "#9333ea", borderColor: "#7e22ce" }}
                className="w-3.5 h-3.5 rounded-sm border inline-block shrink-0"
              />
              <span>{t("legendMakeup")}</span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-text-secondary">
              <span
                style={{ backgroundColor: "#d97706", borderColor: "#b45309" }}
                className="w-3.5 h-3.5 rounded-sm border inline-block shrink-0"
              />
              <span>{t("legendConflict")}</span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-text-secondary">
              <span
                style={{ backgroundColor: "#2b7fff", borderColor: "#1a65d8" }}
                className="w-3.5 h-3.5 rounded-sm border inline-block shrink-0"
              />
              <span>{t("legendRegular")}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Timetable Grid ── */}
      {isLoading ? (
        <div className="flex justify-center py-24 bg-surface-card border border-surface-border rounded-2xl">
          <div className="animate-spin w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <WeeklyGrid
          sessions={filteredSessions}
          weekStart={currentMonday}
          showEvening={showEvening}
          onPrevWeek={prevWeek}
          onNextWeek={nextWeek}
          onReschedule={setRescheduleSession}
          onCancel={setCancelSession}
          lecturerName={user?.fullName}
        />
      )}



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
