"use client";
import { useState, useMemo, useEffect } from 'react';
import {
  PiX, PiKey, PiShieldCheck, PiShieldSlash,
  PiUserFocus, PiCalendarCheck, PiBookOpen,
  PiPlus, PiTrash, PiFloppyDisk, PiMagnifyingGlass, PiCaretDown,
  PiCheck, PiFileText, PiWarningCircle,
  PiClockCounterClockwise, PiSignIn, PiClipboard, PiGear, PiGraduationCap, PiCamera,
  PiUser,
} from 'react-icons/pi';
import clsx from 'clsx';
import type { ActivityLog } from '../_types';
import type { User } from '@/lib/types/api';
import { ALL_SUBJECTS, SUBJECT_NAMES } from '../_utils';
import { useTranslations, useLocale } from 'next-intl';
import ConfirmModal from '../../_components/ConfirmModal';
import { useUpdateUser, useUpdateUserStatus, useResetPassword } from '@/lib/api/hooks/users';
import { useDeleteBiometricData } from '@/lib/api/hooks/attendance';
import toast from 'react-hot-toast';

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
            <PiUserFocus size={20} className={clsx("mx-auto mb-1", user.hasFaceRegistered ? "text-emerald-500" : "text-slate-400")} />
            <p className="text-lg font-bold text-text-primary">
              {user.hasFaceRegistered ? (language === 'vi' ? 'Đã có' : 'Yes') : (language === 'vi' ? 'Chưa có' : 'No')}
            </p>
            <p className="text-[10px] text-text-muted uppercase font-semibold">Face Data</p>
          </div>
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
            {user.studentId || user.username}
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
          onClick={() => onAction('reset', language === 'vi' ? 'Reset mật khẩu' : 'Reset Password', language === 'vi' ? `Bạn có chắc chắn muốn đặt lại mật khẩu của ${user.fullName} về mặc định?` : `Are you sure you want to reset ${user.fullName}'s password to default?`)}
          className="w-full flex items-center gap-3 px-4 py-3 bg-surface-input hover:bg-amber-500/10 border border-surface-border rounded-2xl trans-all group"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/20 trans-all">
            <PiKey size={18} className="text-amber-600" />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-text-primary">{language === 'vi' ? 'Reset mật khẩu' : 'Reset password'}</p>
            <p className="text-[11px] text-text-muted">{language === 'vi' ? 'Đặt lại về mật khẩu tự tạo' : 'Reset to auto-generated password'}</p>
          </div>
        </button>
        <button
          onClick={() => {
            const title = user.isActive ? (language === 'vi' ? 'Khóa tài khoản' : 'Lock Account') : (language === 'vi' ? 'Kích hoạt tài khoản' : 'Reactivate Account');
            const message = user.isActive 
              ? (language === 'vi' ? `Bạn có chắc chắn muốn khóa tài khoản của ${user.fullName}? Người dùng này sẽ không thể đăng nhập vào hệ thống.` : `Are you sure you want to lock ${user.fullName}'s account? They will not be able to log in.`)
              : (language === 'vi' ? `Bạn muốn kích hoạt lại tài khoản của ${user.fullName}?` : `Do you want to reactivate ${user.fullName}'s account?`);
            onAction('lock', title, message);
          }}
          className={clsx(
            "w-full flex items-center gap-3 px-4 py-3 border rounded-2xl trans-all group",
            user.isActive
              ? "bg-surface-input hover:bg-sp-absent/10 border-surface-border"
              : "bg-surface-input hover:bg-sp-present/10 border-surface-border",
          )}
        >
          <div
            className={clsx(
              "w-9 h-9 rounded-xl flex items-center justify-center trans-all",
              user.isActive
                ? "bg-sp-absent/10 group-hover:bg-sp-absent/20"
                : "bg-sp-present/10 group-hover:bg-sp-present/20",
            )}
          >
            {user.isActive ? (
              <PiShieldSlash size={18} className="text-sp-absent" />
            ) : (
              <PiShieldCheck size={18} className="text-sp-present" />
            )}
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-text-primary">
              {user.isActive ? (language === 'vi' ? "Khóa tài khoản" : "Lock account") : (language === 'vi' ? "Kích hoạt lại" : "Reactivate")}
            </p>
            <p className="text-[11px] text-text-muted">
              {user.isActive
                ? (language === 'vi' ? "Chặn người dùng truy cập hệ thống" : "Block user from system")
                : (language === 'vi' ? "Cho phép đăng nhập trở lại" : "Allow logging in again")}
            </p>
          </div>
        </button>
        {user.role === 'student' && (
          <button
            onClick={() => onAction('delete-face', language === 'vi' ? 'Xóa Face Data' : 'Delete Face Data', language === 'vi' ? `Bạn có chắc chắn muốn xóa dữ liệu khuôn mặt của sinh viên ${user.fullName}?` : `Are you sure you want to delete biometric data for ${user.fullName}?`)}
            className={clsx(
              "w-full flex items-center gap-3 px-4 py-3 border rounded-2xl trans-all group",
              user.hasFaceRegistered
                ? "bg-amber-50 hover:bg-amber-100 border-amber-200"
                : "bg-surface-input border-surface-border opacity-50 cursor-not-allowed"
            )}
            disabled={!user.hasFaceRegistered}
          >
            <div className="w-9 h-9 rounded-xl flex items-center justify-center trans-all bg-amber-500/10 group-hover:bg-amber-500/20">
              <PiTrash size={18} className={user.hasFaceRegistered ? "text-amber-600" : "text-text-muted"} />
            </div>
            <div className="text-left">
              <p className={clsx("text-sm font-semibold", user.hasFaceRegistered ? "text-amber-700" : "text-text-primary")}>
                {language === 'vi' ? 'Xóa Face Data' : 'Delete Face Data'}
              </p>
              <p className="text-[11px] text-text-muted opacity-80">
                {language === 'vi' ? 'Xóa dữ liệu sinh trắc học' : 'Clear biometric data'}
              </p>
            </div>
          </button>
        )}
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
        <div className="text-center py-8 text-text-muted text-sm border border-dashed border-surface-border rounded-2xl">
          {language === 'vi' ? 'Thông tin môn học chưa được kết nối API chi tiết.' : 'Subject data not connected to API yet.'}
        </div>
      </div>
    );
  }

  // Lecturer
  return (
    <div className="space-y-4">
      <div className="text-center py-8 text-text-muted text-sm border border-dashed border-surface-border rounded-2xl">
        {language === 'vi' ? 'Thông tin phân công chưa được kết nối API chi tiết.' : 'Assignment data not connected to API yet.'}
      </div>
    </div>
  );
}

/* ─── Tab: Lịch sử ─── */
function TabHistory({ user }: { user: User }) {
  const language = useLocale();
  
  return (
    <div className="flex flex-col items-center justify-center py-16 text-text-muted border border-dashed border-surface-border rounded-2xl">
      <PiClockCounterClockwise size={32} className="mb-3 opacity-40" />
      <p className="text-sm">{language === 'vi' ? 'Nhật ký hoạt động chưa được hỗ trợ từ API.' : 'Activity log not supported by API yet.'}</p>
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
  
  const { mutateAsync: updateUser, isPending: isUpdating } = useUpdateUser();
  const { mutateAsync: updateStatus, isPending: isUpdatingStatus } = useUpdateUserStatus();
  const { mutateAsync: resetPassword, isPending: isResetting } = useResetPassword();
  const { mutateAsync: deleteBiometric, isPending: isDeletingFace } = useDeleteBiometricData();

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

  const [confirmAction, setConfirmAction] = useState<{ type: 'lock' | 'reset' | 'delete-face' | null, title: string, message: string }>({ type: null, title: '', message: '' });

  const handleConfirm = async () => {
    if (!user) return;
    try {
      if (confirmAction.type === 'lock') {
        await updateStatus({ id: user.userId, isActive: !user.isActive });
        toast.success(user.isActive ? "Đã khóa tài khoản thành công" : "Đã kích hoạt tài khoản thành công");
      } else if (confirmAction.type === 'reset') {
        const res = await resetPassword(user.userId);
        if (res.temporaryPassword) {
           toast.success(`Mật khẩu mới: ${res.temporaryPassword}`, { duration: 10000 });
        } else {
           toast.success("Đặt lại mật khẩu thành công");
        }
      } else if (confirmAction.type === 'delete-face') {
        await deleteBiometric(user.userId);
        toast.success(language === 'vi' ? 'Đã xóa dữ liệu khuôn mặt' : 'Face data deleted successfully');
      }
      setConfirmAction({ type: null, title: '', message: '' });
      onClose(); // Đóng modal để UI cập nhật lại (hoặc có thể giữ modal và chỉ refetch)
    } catch (err: any) {
      toast.error(err?.message || "Có lỗi xảy ra");
    }
  };
  
  const handleSaveChanges = async () => {
    if (!user) return;
    if (editName !== user.fullName) {
      try {
        await updateUser({ id: user.userId, data: { fullName: editName } });
        toast.success("Cập nhật thông tin thành công");
        onClose();
      } catch (err: any) {
        toast.error(err?.message || "Có lỗi xảy ra");
      }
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
        confirmText={confirmAction.type === 'lock' && user?.isActive === false ? (language === 'vi' ? 'Kích hoạt' : 'Reactivate') : undefined}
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
                  {user.avatarUrl ? (
                     <img src={user.avatarUrl} alt={user.fullName} className="w-14 h-14 rounded-2xl border-2 border-surface-border object-cover shadow-sm" />
                  ) : (
                     <div className="w-14 h-14 rounded-2xl bg-surface-input flex items-center justify-center font-bold text-xl text-text-muted border-2 border-surface-border">
                        {user.fullName.charAt(0).toUpperCase()}
                     </div>
                  )}
                  <div>
                    <h2 className="font-heading text-xl font-bold text-text-primary">{user.fullName}</h2>
                    <span
                      className={clsx(
                        "text-[10px] font-bold px-2 py-0.5 rounded-md mt-1 inline-block uppercase tracking-wider",
                        user.role === "lecturer"
                          ? "bg-accent/10 text-accent"
                          : (user.role === "admin" ? "bg-red-500/10 text-red-600" : "bg-blue-500/10 text-blue-600"),
                      )}
                    >
                      {t(user.role)}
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
                  disabled={isUpdating}
                  className="flex-1 px-4 py-2.5 border border-surface-border rounded-2xl text-sm font-semibold text-text-secondary hover:bg-surface-card-hover trans-all disabled:opacity-50"
                >
                  {t("cancel")}
                </button>
                <button
                  onClick={handleSaveChanges}
                  disabled={isUpdating}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold text-white trans-all hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
                  style={{
                    background: "linear-gradient(135deg, #10b981, #059669)",
                    boxShadow: "0 4px 15px rgba(16, 185, 129, 0.3)",
                  }}
                >
                  <PiFloppyDisk size={16} /> {isUpdating ? 'Đang lưu...' : t("saveChanges")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
