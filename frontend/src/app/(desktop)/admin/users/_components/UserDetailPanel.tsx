"use client";
import { useState, useMemo } from 'react';
import {
  PiX, PiKey, PiShieldCheck, PiShieldSlash,
  PiUserFocus, PiCalendarCheck, PiBookOpen,
  PiPlus, PiTrash, PiFloppyDisk, PiMagnifyingGlass, PiCaretDown,
  PiCheck, PiFileText, PiWarningCircle,
  PiClockCounterClockwise, PiSignIn, PiClipboard, PiGear, PiGraduationCap, PiCamera,
  PiUser,
} from 'react-icons/pi';
import clsx from 'clsx';
import type { User, ActivityLog } from '../_types';
import { ALL_SUBJECTS, SUBJECT_NAMES } from '../_utils';
import { useTranslations, useLocale } from 'next-intl';
import ConfirmModal from '../../_components/ConfirmModal';

interface Props {
  user: User | null;
  isOpen: boolean;
  editName: string;
  setEditName: (v: string) => void;
  editSubjects: string[];
  addSubject: (code: string) => void;
  removeSubject: (code: string) => void;
  onClose: () => void;
}

type TabKey = 'info' | 'subjects' | 'history';

/* ─── Activity type icon & color mapping ─── */
function activityMeta(type: ActivityLog['type']) {
  switch (type) {
    case 'login':      return { icon: PiSignIn, color: 'text-blue-500', bg: 'bg-blue-500/10' };
    case 'attendance':  return { icon: PiClipboard, color: 'text-sp-present', bg: 'bg-sp-present/10' };
    case 'system':      return { icon: PiGear, color: 'text-amber-500', bg: 'bg-amber-500/10' };
    case 'enrollment':  return { icon: PiGraduationCap, color: 'text-violet-500', bg: 'bg-violet-500/10' };
    case 'face':        return { icon: PiCamera, color: 'text-cyan-500', bg: 'bg-cyan-500/10' };
    default:            return { icon: PiClockCounterClockwise, color: 'text-text-muted', bg: 'bg-surface-input' };
  }
}

function formatTimestamp(ts: string, locale: string) {
  const d = new Date(ts);
  const day = d.toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = d.toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit' });
  return { day, time };
}

/* ─── Subject assignment dropdown with search ─── */
function SubjectDropdown({
  assigned,
  onAdd,
  label,
}: {
  assigned: string[];
  onAdd: (code: string) => void;
  label?: string;
}) {
  const language = useLocale();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const available = useMemo(
    () =>
      ALL_SUBJECTS.filter(
        (s) =>
          !assigned.includes(s) &&
          (s.toLowerCase().includes(query.toLowerCase()) ||
            SUBJECT_NAMES[s]?.toLowerCase().includes(query.toLowerCase())),
      ),
    [assigned, query],
  );

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((p) => !p)}
        className="flex items-center gap-2 px-4 py-2.5 border border-dashed border-accent/40 text-accent text-sm font-semibold rounded-2xl hover:bg-accent/5 trans-all w-full justify-center"
      >
        <PiPlus size={16} /> {label ?? (language === 'vi' ? "Thêm môn" : "Add Subject")} <PiCaretDown size={14} className={clsx("trans-all", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 bottom-full mb-2 bg-surface-card border border-surface-border rounded-2xl shadow-2xl z-50 overflow-hidden animate-fade-in-up">
          <div className="p-3 border-b border-surface-border">
            <div className="flex items-center gap-2 bg-surface-input rounded-xl px-3 py-2">
              <PiMagnifyingGlass size={14} className="text-text-muted" />
              <input
                type="text"
                placeholder={language === 'vi' ? "Tìm mã hoặc tên môn..." : "Search code or name..."}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-sm text-text-primary flex-1"
                autoFocus
              />
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto custom-scrollbar">
            {available.length === 0 ? (
              <p className="px-4 py-3 text-xs text-text-muted text-center">{language === 'vi' ? "Không tìm thấy môn phù hợp" : "No matching subjects found"}</p>
            ) : (
              available.map((code) => (
                <button
                  key={code}
                  onClick={() => { onAdd(code); setQuery(""); }}
                  className="flex items-center justify-between w-full px-4 py-2.5 text-left hover:bg-accent/5 trans-all group"
                >
                  <div>
                    <span className="text-sm font-semibold text-text-primary">{code}</span>
                    <span className="text-xs text-text-muted ml-2">{SUBJECT_NAMES[code]}</span>
                  </div>
                  <PiPlus size={14} className="text-text-muted group-hover:text-accent trans-color" />
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Tab: Thông tin ─── */
function TabInfo({ user, editName, setEditName, onAction }: { user: User, editName: string, setEditName: (v: string) => void, onAction: (type: 'lock' | 'reset', title: string, message: string) => void }) {
  const t = useTranslations('Admin');
  const language = useLocale();
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Left: Info */}
      <div className="space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-surface-input rounded-2xl p-4 text-center">
            <PiUserFocus size={20} className="mx-auto text-accent mb-1" />
            <p className="text-lg font-bold text-text-primary">
              {user.faceImages}
              <span className="text-sm text-text-muted">/{user.faceRequired}</span>
            </p>
            <p className="text-[10px] text-text-muted uppercase font-semibold">Face Data</p>
          </div>
          {user.role === 'student' && user.attendanceRate !== undefined && (
            <div className="bg-surface-input rounded-2xl p-4 text-center">
              <PiCalendarCheck size={20} className="mx-auto text-sp-present mb-1" />
              <p className="text-lg font-bold text-text-primary">{user.attendanceRate}%</p>
              <p className="text-[10px] text-text-muted uppercase font-semibold">{language === 'vi' ? 'Chuyên cần' : 'Attendance'}</p>
            </div>
          )}
        </div>

        {/* Edit Name */}
        <div>
          <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
            {t("fullName")}
          </label>
          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="w-full bg-surface-input border border-surface-border rounded-2xl px-4 py-3 text-sm text-text-primary outline-none focus:border-accent trans-all"
          />
        </div>

        {/* MSSV / Mã GV */}
        <div>
          <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
            {user.role === "lecturer" ? (language === 'vi' ? "Mã giảng viên" : "Lecturer ID") : (language === 'vi' ? "Mã sinh viên" : "Student ID")}
          </label>
          <div className="w-full bg-surface-input border border-surface-border rounded-2xl px-4 py-3 text-sm text-text-primary font-mono text-blue-600 dark:text-blue-400 font-bold">
            {user.mssv}
          </div>
        </div>

        {/* Email */}
        <div>
          <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
            Email
          </label>
          <div className="w-full bg-surface-input border border-surface-border rounded-2xl px-4 py-3 text-sm text-text-primary">
            {user.email}
          </div>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="space-y-3">
        <h3 className="text-xs uppercase text-text-muted font-semibold tracking-wider">{language === 'vi' ? 'Hành động' : 'Actions'}</h3>
        <button 
          onClick={() => onAction('reset', language === 'vi' ? 'Reset mật khẩu' : 'Reset Password', language === 'vi' ? `Bạn có chắc chắn muốn đặt lại mật khẩu của ${user.name} về mặc định?` : `Are you sure you want to reset ${user.name}'s password to default?`)}
          className="w-full flex items-center gap-3 px-4 py-3 bg-surface-input hover:bg-amber-500/10 border border-surface-border rounded-2xl trans-all group"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/20 trans-all">
            <PiKey size={18} className="text-amber-600" />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-text-primary">{language === 'vi' ? 'Reset mật khẩu' : 'Reset password'}</p>
            <p className="text-[11px] text-text-muted">{language === 'vi' ? 'Đặt lại về mật khẩu mặc định' : 'Reset to default password'}</p>
          </div>
        </button>
        <button
          onClick={() => {
            const title = user.status === 'active' ? (language === 'vi' ? 'Khóa tài khoản' : 'Lock Account') : (language === 'vi' ? 'Kích hoạt tài khoản' : 'Reactivate Account');
            const message = user.status === 'active' 
              ? (language === 'vi' ? `Bạn có chắc chắn muốn khóa tài khoản của ${user.name}? Người dùng này sẽ không thể đăng nhập vào hệ thống.` : `Are you sure you want to lock ${user.name}'s account? They will not be able to log in.`)
              : (language === 'vi' ? `Bạn muốn kích hoạt lại tài khoản của ${user.name}?` : `Do you want to reactivate ${user.name}'s account?`);
            onAction('lock', title, message);
          }}
          className={clsx(
            "w-full flex items-center gap-3 px-4 py-3 border rounded-2xl trans-all group",
            user.status === "active"
              ? "bg-surface-input hover:bg-sp-absent/10 border-surface-border"
              : "bg-surface-input hover:bg-sp-present/10 border-surface-border",
          )}
        >
          <div
            className={clsx(
              "w-9 h-9 rounded-xl flex items-center justify-center trans-all",
              user.status === "active"
                ? "bg-sp-absent/10 group-hover:bg-sp-absent/20"
                : "bg-sp-present/10 group-hover:bg-sp-present/20",
            )}
          >
            {user.status === "active" ? (
              <PiShieldSlash size={18} className="text-sp-absent" />
            ) : (
              <PiShieldCheck size={18} className="text-sp-present" />
            )}
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-text-primary">
              {user.status === "active" ? (language === 'vi' ? "Khóa tài khoản" : "Lock account") : (language === 'vi' ? "Kích hoạt lại" : "Reactivate")}
            </p>
            <p className="text-[11px] text-text-muted">
              {user.status === "active"
                ? (language === 'vi' ? "Chặn người dùng truy cập hệ thống" : "Block user from system")
                : (language === 'vi' ? "Cho phép đăng nhập trở lại" : "Allow logging in again")}
            </p>
          </div>
        </button>
      </div>
    </div>
  );
}

/* ─── Tab: Môn học ─── */
function TabSubjects({
  user, editSubjects, addSubject, removeSubject,
}: {
  user: User; editSubjects: string[]; addSubject: (c: string) => void; removeSubject: (c: string) => void;
}) {
  const language = useLocale();
  if (user.role === "student") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-xs uppercase text-text-muted font-semibold tracking-wider flex items-center gap-1">
            <PiBookOpen size={14} /> {language === 'vi' ? 'Môn học & Chuyên cần' : 'Subjects & Attendance'}
          </label>
          <span className="text-xs text-text-muted font-medium">
            {user.subjectAttendance?.length ?? 0} {language === 'vi' ? 'môn' : 'subjects'}
          </span>
        </div>

        {/* Compact subject grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {user.subjectAttendance?.map((sa) => {
            const rate = sa.total > 0 ? Math.round((sa.present / sa.total) * 100) : 0;
            const isLow = rate < 80;
            return (
              <div
                key={sa.code}
                className="bg-surface-input border border-surface-border rounded-2xl p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <span className="text-sm font-bold text-text-primary">{sa.code}</span>
                    <p className="text-[11px] text-text-muted truncate">{sa.name}</p>
                  </div>
                  <span
                    className={clsx(
                      "text-xs font-bold px-2 py-0.5 rounded-lg shrink-0 ml-2",
                      rate >= 80
                        ? "bg-sp-present/10 text-sp-present"
                        : rate >= 50
                          ? "bg-sp-late/10 text-sp-late"
                          : "bg-sp-absent/10 text-sp-absent",
                    )}
                  >
                    {rate}%
                  </span>
                </div>

                <div className="w-full h-1.5 bg-surface-border rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${rate}%`,
                      background:
                        rate >= 80
                          ? "linear-gradient(135deg, #10b981, #059669)"
                          : rate >= 50
                            ? "linear-gradient(135deg, #f59e0b, #d97706)"
                            : "linear-gradient(135deg, #ef4444, #dc2626)",
                    }}
                  />
                </div>

                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1 text-sp-present font-semibold">
                    <PiCheck size={10} /> {sa.present}
                  </span>
                  <span className="flex items-center gap-1 text-sp-absent font-semibold">
                    <PiX size={10} /> {sa.absent}
                  </span>
                  <span className="text-text-muted">/ {sa.total} {language === 'vi' ? 'buổi' : 'sessions'}</span>
                </div>

                {sa.note && (
                  <div className="flex items-start gap-1.5 bg-amber-500/5 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
                    <PiFileText size={11} className="text-amber-600 mt-0.5 shrink-0" />
                    <p className="text-[10px] text-amber-700 dark:text-amber-400 leading-relaxed line-clamp-2">{sa.note}</p>
                  </div>
                )}

                {isLow && !sa.note && (
                  <div className="flex items-center gap-1.5 text-[10px] text-sp-absent/80">
                    <PiWarningCircle size={10} />
                    <span>{language === 'vi' ? 'Dưới 80%, cần theo dõi' : 'Below 80%, monitoring required'}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {(!user.subjectAttendance || user.subjectAttendance.length === 0) && (
          <div className="text-center py-8 text-text-muted text-sm">
            {language === 'vi' ? 'Chưa có dữ liệu chuyên cần' : 'No attendance data yet'}
          </div>
        )}

        {/* Assign more */}
        <SubjectDropdown assigned={editSubjects} onAdd={addSubject} label={language === 'vi' ? 'Đăng ký thêm môn' : 'Register additional subjects'} />
      </div>
    );
  }

  // Lecturer
  return (
    <div className="space-y-4">
      <label className="text-xs uppercase text-text-muted font-semibold tracking-wider flex items-center gap-1">
        <PiBookOpen size={14} /> {language === 'vi' ? 'Môn được phân công' : 'Assigned Subjects'}
      </label>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {editSubjects.map((code) => (
          <div
            key={code}
            className="flex items-center justify-between bg-surface-input border border-surface-border rounded-2xl px-4 py-3 group"
          >
            <div>
              <span className="text-sm font-bold text-text-primary">{code}</span>
              <span className="text-xs text-text-muted ml-2">{SUBJECT_NAMES[code] ?? code}</span>
            </div>
            <button
              onClick={() => removeSubject(code)}
              className="p-1.5 rounded-lg text-text-muted hover:text-sp-absent hover:bg-sp-absent/10 trans-all opacity-0 group-hover:opacity-100"
            >
              <PiTrash size={14} />
            </button>
          </div>
        ))}
      </div>

      {editSubjects.length === 0 && (
        <div className="text-center py-8 text-text-muted text-sm rounded-2xl border border-dashed border-surface-border">
          {language === 'vi' ? 'Chưa có môn nào được phân công' : 'No assigned subjects yet'}
        </div>
      )}

      <SubjectDropdown assigned={editSubjects} onAdd={addSubject} label={language === 'vi' ? 'Giao thêm môn' : 'Assign more subjects'} />
    </div>
  );
}

/* ─── Tab: Lịch sử ─── */
function TabHistory({ user }: { user: User }) {
  const language = useLocale();
  const logs = user.activityLogs ?? [];

  const getActionText = (action: string) => {
    if (language === 'vi') return action;
    if (action === 'Đăng nhập') return 'Login';
    if (action === 'Điểm danh') return 'Attendance';
    if (action === 'Cập nhật Face Data') return 'Update Face Data';
    if (action === 'Đăng ký môn') return 'Enroll Subject';
    if (action === 'Thay đổi mật khẩu') return 'Change Password';
    if (action === 'Mở điểm danh') return 'Start Session';
    if (action === 'Đóng điểm danh') return 'Close Session';
    if (action === 'Phân công môn') return 'Assign Subject';
    if (action === 'Xuất báo cáo') return 'Export Report';
    return action;
  };

  const getDetailText = (detail: string) => {
    if (language === 'vi') return detail;
    return detail
      .replace('Đăng nhập từ', 'Logged in from')
      .replace('Có mặt buổi', 'Present at')
      .replace('Vắng buổi', 'Absent at')
      .replace('không phép', 'unexcused')
      .replace('Phòng', 'Room')
      .replace('Upload thêm', 'Uploaded')
      .replace('ảnh nhận diện', 'face images')
      .replace('Đăng ký môn', 'Enrolled')
      .replace('Mật khẩu đã được thay đổi thành công', 'Password changed successfully')
      .replace('Khởi tạo phiên điểm danh', 'Created attendance session')
      .replace('Kết thúc phiên', 'Closed session')
      .replace('SV có mặt', 'students present')
      .replace('Được phân công môn', 'Assigned subject')
      .replace('Xuất báo cáo chuyên cần', 'Exported attendance report')
      .replace('tuần', 'week');
  };

  if (logs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-text-muted">
        <PiClockCounterClockwise size={32} className="mb-3 opacity-40" />
        <p className="text-sm">{language === 'vi' ? 'Chưa có hoạt động nào được ghi nhận' : 'No activities recorded yet'}</p>
      </div>
    );
  }

  return (
    <div className="bg-surface-input border border-surface-border rounded-2xl overflow-hidden">
      <table className="w-full text-left">
        <thead>
          <tr className="border-b border-surface-border text-[11px] uppercase text-text-muted tracking-wider">
            <th className="py-2.5 px-4 font-semibold">{language === 'vi' ? 'Hoạt động' : 'Activity'}</th>
            <th className="py-2.5 px-4 font-semibold">{language === 'vi' ? 'Chi tiết' : 'Details'}</th>
            <th className="py-2.5 px-4 font-semibold text-right">{language === 'vi' ? 'Thời gian' : 'Time'}</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => {
            const meta = activityMeta(log.type);
            const Icon = meta.icon;
            const ts = formatTimestamp(log.timestamp, language);
            return (
              <tr key={log.id} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover/50 trans-color">
                <td className="py-2 px-4">
                  <div className="flex items-center gap-2">
                    <div className={clsx("w-6 h-6 rounded-md flex items-center justify-center shrink-0", meta.bg)}>
                      <Icon size={12} className={meta.color} />
                    </div>
                    <span className="text-sm font-semibold text-text-primary whitespace-nowrap">{getActionText(log.action)}</span>
                  </div>
                </td>
                <td className="py-2 px-4 text-xs text-text-secondary">{getDetailText(log.detail)}</td>
                <td className="py-2 px-4 text-right whitespace-nowrap">
                  <p className="text-xs font-semibold text-text-primary">{ts.day}</p>
                  <p className="text-[10px] text-text-muted">{ts.time}</p>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ─── Main Modal ─── */
export default function UserDetailPanel({
  user, isOpen, editName, setEditName, editSubjects,
  addSubject, removeSubject, onClose,
}: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();
  const [activeTab, setActiveTab] = useState<TabKey>('info');

  /* ─── Tab definitions ─── */
  const TABS = useMemo(() => [
    { key: 'info' as TabKey, label: language === 'vi' ? 'Thông tin' : 'Information', icon: PiUser },
    { key: 'subjects' as TabKey, label: language === 'vi' ? 'Môn học' : 'Subjects', icon: PiBookOpen },
    { key: 'history' as TabKey, label: t('history'), icon: PiClockCounterClockwise },
  ], [language, t]);

  // Reset tab when a new user is opened
  const handleClose = () => {
    onClose();
    setTimeout(() => setActiveTab('info'), 300);
  };

  const [confirmAction, setConfirmAction] = useState<{ type: 'lock' | 'reset' | null, title: string, message: string }>({ type: null, title: '', message: '' });

  const handleConfirm = () => {
    if (confirmAction.type === 'lock') {
      console.log('Lock user', user?.id);
      // Toggle status logic here
    } else if (confirmAction.type === 'reset') {
      console.log('Reset password', user?.id);
    }
  };

  return (
    <>
      <ConfirmModal
        isOpen={confirmAction.type !== null}
        title={confirmAction.title}
        message={confirmAction.message}
        type={confirmAction.type === 'lock' ? 'lock' : 'warning'}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction({ type: null, title: '', message: '' })}
        confirmText={confirmAction.type === 'lock' && user?.status !== 'active' ? (language === 'vi' ? 'Kích hoạt' : 'Reactivate') : undefined}
      />
      {/* Overlay */}
      <div
        className={clsx(
          "fixed inset-0 bg-black/50 backdrop-blur-sm z-40 trans-all",
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        )}
        onClick={handleClose}
      />

      {/* Centered Modal */}
      <div
        className={clsx(
          "fixed inset-0 z-50 flex items-center justify-center p-4 trans-all",
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        )}
      >
        <div
          className={clsx(
            "bg-surface-card w-full max-w-[820px] rounded-3xl shadow-2xl border border-surface-border flex flex-col trans-all overflow-hidden",
            isOpen ? "scale-100 translate-y-0" : "scale-95 translate-y-4",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {user && (
            <>
              {/* ─── Header ─── */}
              <div className="px-8 pt-6 pb-0 flex items-start justify-between gap-6">
                <div className="flex items-center gap-4">
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="w-14 h-14 rounded-2xl border-2 border-surface-border object-cover shadow-sm"
                  />
                  <div>
                    <h2 className="font-heading text-xl font-bold text-text-primary">{user.name}</h2>
                    <span
                      className={clsx(
                        "text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 inline-block uppercase tracking-wider",
                        user.role === "lecturer"
                          ? "bg-accent/10 text-accent"
                          : "bg-blue-500/10 text-blue-600",
                      )}
                    >
                      {user.role === "lecturer" ? t("lecturer") : t("student")}
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleClose}
                  className="p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-surface-input trans-all shrink-0"
                >
                  <PiX size={20} />
                </button>
              </div>

              {/* ─── Tabs ─── */}
              <div className="px-8 pt-4 flex gap-1 border-b border-surface-border">
                {TABS.map(({ key, label, icon: TabIcon }) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key)}
                    className={clsx(
                      "flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-t-xl trans-all relative",
                      activeTab === key
                        ? "text-accent"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    <TabIcon size={15} />
                    {label}
                    {/* Active indicator */}
                    {activeTab === key && (
                      <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-accent" />
                    )}
                  </button>
                ))}
              </div>

              {/* ─── Tab Content ─── */}
              <div className="px-8 py-6 flex-1 overflow-y-auto custom-scrollbar">
                {activeTab === 'info' && (
                  <TabInfo user={user} editName={editName} setEditName={setEditName} onAction={(type, title, message) => setConfirmAction({ type, title, message })} />
                )}
                {activeTab === 'subjects' && (
                  <TabSubjects
                    user={user}
                    editSubjects={editSubjects}
                    addSubject={addSubject}
                    removeSubject={removeSubject}
                  />
                )}
                {activeTab === 'history' && (
                  <TabHistory user={user} />
                )}
              </div>

              {/* ─── Footer ─── */}
              <div className="px-8 py-4 border-t border-surface-border flex gap-3">
                <button
                  onClick={handleClose}
                  className="flex-1 px-4 py-2.5 border border-surface-border rounded-2xl text-sm font-semibold text-text-secondary hover:bg-surface-card-hover trans-all"
                >
                  {t("cancel")}
                </button>
                <button
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 hover:shadow-lg"
                  style={{
                    background: "linear-gradient(135deg, #10b981, #059669)",
                    boxShadow: "0 4px 15px rgba(16, 185, 129, 0.3)",
                  }}
                >
                  <PiFloppyDisk size={16} /> {t("saveChanges")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
