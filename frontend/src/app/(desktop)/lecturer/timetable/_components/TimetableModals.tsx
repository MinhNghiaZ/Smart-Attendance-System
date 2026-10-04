"use client";
import { useState, useMemo, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { PiX, PiCalendarBlank, PiMapPin, PiClock } from "react-icons/pi";
import clsx from "clsx";
import { getLocalizedCourseName } from "../_utils/course-name";
import type {
  TimetableSession,
  TimetableSchedule,
  RoomOption,
} from "@/lib/api/hooks/timetable";
import type {
  RescheduleSessionDto,
  CancelSessionDto,
  CreateMakeUpSessionDto,
} from "@/lib/api/hooks/timetable";

// ── Shared Modal Shell ────────────────────────────────────────────────────────

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-surface-card rounded-2xl border border-surface-border shadow-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-border">
          <h2 className="font-bold text-base text-text-primary">{title}</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-card-hover transition-colors"
          >
            <PiX size={18} />
          </button>
        </div>
        {/* Body */}
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

// ── Form helpers ──────────────────────────────────────────────────────────────

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-text-muted uppercase tracking-wider">
        {label}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full px-3 py-2.5 bg-surface-card-hover border border-surface-border rounded-xl text-sm text-text-primary focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-colors";

// ── 24-Hour Vietnam Time Select Component ─────────────────────────────────────

export const STANDARD_TIME_OPTIONS: string[] = (() => {
  const list: string[] = [];
  for (let h = 6; h <= 22; h++) {
    for (let m = 0; m < 60; m += 15) {
      if (h === 22 && m > 0) break;
      const hh = String(h).padStart(2, "0");
      const mm = String(m).padStart(2, "0");
      list.push(`${hh}:${mm}`);
    }
  }
  return list;
})();

function TimeSelect({
  value,
  onChange,
  placeholder = "--:--",
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const options = useMemo(() => {
    if (value && !STANDARD_TIME_OPTIONS.includes(value)) {
      return [...STANDARD_TIME_OPTIONS, value].sort();
    }
    return STANDARD_TIME_OPTIONS;
  }, [value]);

  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={clsx(
          inputClass,
          "appearance-none pr-9 font-medium cursor-pointer"
        )}
      >
        <option value="">{placeholder}</option>
        {options.map((t) => (
          <option key={t} value={t} className="bg-surface-card text-text-primary">
            {t}
          </option>
        ))}
      </select>
      <PiClock
        size={16}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
      />
    </div>
  );
}

// ── Reschedule Modal ──────────────────────────────────────────────────────────

interface RescheduleModalProps {
  session: TimetableSession;
  rooms: RoomOption[];
  onConfirm: (dto: RescheduleSessionDto) => void;
  onClose: () => void;
  isPending: boolean;
}

export function RescheduleModal({
  session,
  rooms,
  onConfirm,
  onClose,
  isPending,
}: RescheduleModalProps) {
  const t = useTranslations("Lecturer.Timetable");
  const locale = useLocale();
  const [newDate, setNewDate] = useState("");
  const [newRoomId, setNewRoomId] = useState("");
  const [newStartTime, setNewStartTime] = useState(session.startTime || "");
  const [newEndTime, setNewEndTime] = useState(session.endTime || "");
  const [reason, setReason] = useState("");

  useEffect(() => {
    setNewStartTime(session.startTime || "");
    setNewEndTime(session.endTime || "");
  }, [session.sessionId, session.startTime, session.endTime]);

  const courseDisplayName = getLocalizedCourseName(
    session.courseName,
    session.courseCode,
    locale
  );

  function handleSubmit() {
    if (!newDate) return;
    const dto: RescheduleSessionDto = {
      newDate,
      ...(newRoomId ? { newRoomId } : {}),
      ...(newStartTime ? { newStartTime } : {}),
      ...(newEndTime ? { newEndTime } : {}),
      ...(reason ? { reason } : {}),
    };
    onConfirm(dto);
  }

  return (
    <ModalShell title={t("rescheduleTitle")} onClose={onClose}>
      {/* Session info */}
      <div className="mb-5 p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl">
        <p className="font-bold text-sm text-text-primary">
          {courseDisplayName}{" "}
          <span className="font-semibold opacity-85">({session.courseCode})</span>
        </p>
        <p className="text-xs text-text-muted mt-1">
          {session.sessionDate} · {session.startTime}–{session.endTime} ·{" "}
          {session.roomCode}
        </p>
      </div>

      <div className="space-y-4">
        <FormField label={t("newDate")}>
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className={inputClass}
          />
        </FormField>

        <FormField label={t("newRoom")}>
          <select
            value={newRoomId}
            onChange={(e) => setNewRoomId(e.target.value)}
            className={inputClass}
          >
            <option value="">
              — {t("keepCurrentRoom")} ({session.roomCode}) —
            </option>
            {rooms.map((r) => (
              <option key={r.roomId} value={r.roomId}>
                {r.room} · {r.building}
              </option>
            ))}
          </select>
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label={t("newStartTime")}>
            <TimeSelect
              value={newStartTime}
              onChange={setNewStartTime}
              placeholder={session.startTime || "--:--"}
            />
          </FormField>
          <FormField label={t("newEndTime")}>
            <TimeSelect
              value={newEndTime}
              onChange={setNewEndTime}
              placeholder={session.endTime || "--:--"}
            />
          </FormField>
        </div>

        <FormField label={t("reason")}>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("reasonPlaceholder")}
            rows={2}
            className={clsx(inputClass, "resize-none")}
          />
        </FormField>
      </div>

      <div className="flex gap-3 mt-6">
        <button
          onClick={onClose}
          className="flex-1 px-4 py-2.5 rounded-xl border border-surface-border text-sm font-semibold text-text-secondary hover:bg-surface-card-hover transition-colors"
        >
          {t("cancel")}
        </button>
        <button
          onClick={handleSubmit}
          disabled={!newDate || isPending}
          className="flex-1 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors"
        >
          {isPending ? t("saving") : t("confirm")}
        </button>
      </div>
    </ModalShell>
  );
}

// ── Cancel Modal ──────────────────────────────────────────────────────────────

interface CancelModalProps {
  session: TimetableSession;
  onConfirm: (dto: CancelSessionDto) => void;
  onClose: () => void;
  isPending: boolean;
}

export function CancelModal({
  session,
  onConfirm,
  onClose,
  isPending,
}: CancelModalProps) {
  const t = useTranslations("Lecturer.Timetable");
  const locale = useLocale();
  const [reason, setReason] = useState("");

  const courseDisplayName = getLocalizedCourseName(
    session.courseName,
    session.courseCode,
    locale
  );

  return (
    <ModalShell title={t("cancelTitle")} onClose={onClose}>
      <div className="mb-5 p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
        <p className="font-bold text-sm text-text-primary">
          {courseDisplayName}{" "}
          <span className="font-semibold opacity-85">({session.courseCode})</span>
        </p>
        <p className="text-xs text-text-muted mt-1">
          {session.sessionDate} · {session.startTime}–{session.endTime} ·{" "}
          {session.roomCode}
        </p>
      </div>

      <FormField label={t("reason")}>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t("reasonPlaceholder")}
          rows={3}
          className={clsx(inputClass, "resize-none")}
        />
      </FormField>

      <div className="flex gap-3 mt-6">
        <button
          onClick={onClose}
          className="flex-1 px-4 py-2.5 rounded-xl border border-surface-border text-sm font-semibold text-text-secondary hover:bg-surface-card-hover transition-colors"
        >
          {t("cancel")}
        </button>
        <button
          onClick={() => onConfirm({ reason: reason || undefined })}
          disabled={isPending}
          className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-sm font-bold transition-colors"
        >
          {isPending ? t("saving") : t("cancelSession")}
        </button>
      </div>
    </ModalShell>
  );
}

// ── Make-Up Modal ─────────────────────────────────────────────────────────────

interface MakeUpModalProps {
  sections: TimetableSchedule[];
  rooms: RoomOption[];
  onConfirm: (dto: CreateMakeUpSessionDto) => void;
  onClose: () => void;
  isPending: boolean;
}

export function MakeUpModal({
  sections,
  rooms,
  onConfirm,
  onClose,
  isPending,
}: MakeUpModalProps) {
  const t = useTranslations("Lecturer.Timetable");
  const [sectionId, setSectionId] = useState("");
  const [makeUpDate, setMakeUpDate] = useState("");
  const [roomId, setRoomId] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [reason, setReason] = useState("");

  const uniqueSections = Array.from(
    new Map(sections.map((s) => [s.sectionId, s])).values()
  );

  function handleSubmit() {
    if (!sectionId || !makeUpDate || !roomId || !startTime || !endTime) return;
    onConfirm({
      sectionId,
      makeUpDate,
      roomId,
      startTime,
      endTime,
      ...(reason ? { reason } : {}),
    });
  }

  const isValid = sectionId && makeUpDate && roomId && startTime && endTime;

  return (
    <ModalShell title={t("makeupTitle")} onClose={onClose}>
      <div className="space-y-4">
        <FormField label={t("selectSection")}>
          <select
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className={inputClass}
          >
            <option value="">— {t("selectClassSection")} —</option>
            {uniqueSections.map((s) => (
              <option key={s.sectionId} value={s.sectionId}>
                {s.courseCode} · {s.semesterName}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label={t("makeupDate")}>
          <input
            type="date"
            value={makeUpDate}
            onChange={(e) => setMakeUpDate(e.target.value)}
            className={inputClass}
          />
        </FormField>

        <FormField label={t("makeupRoom")}>
          <select
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            className={inputClass}
          >
            <option value="">— {t("selectRoom")} —</option>
            {rooms.map((r) => (
              <option key={r.roomId} value={r.roomId}>
                {r.room} · {r.building}
              </option>
            ))}
          </select>
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label={t("makeupStartTime")}>
            <TimeSelect
              value={startTime}
              onChange={setStartTime}
            />
          </FormField>
          <FormField label={t("makeupEndTime")}>
            <TimeSelect
              value={endTime}
              onChange={setEndTime}
            />
          </FormField>
        </div>

        <FormField label={t("makeupNote")}>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("reasonPlaceholder")}
            rows={2}
            className={clsx(inputClass, "resize-none")}
          />
        </FormField>
      </div>

      <div className="flex gap-3 mt-6">
        <button
          onClick={onClose}
          className="flex-1 px-4 py-2.5 rounded-xl border border-surface-border text-sm font-semibold text-text-secondary hover:bg-surface-card-hover transition-colors"
        >
          {t("cancel")}
        </button>
        <button
          onClick={handleSubmit}
          disabled={!isValid || isPending}
          className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-sm font-bold transition-colors"
        >
          {isPending ? t("saving") : t("createMakeup")}
        </button>
      </div>
    </ModalShell>
  );
}
