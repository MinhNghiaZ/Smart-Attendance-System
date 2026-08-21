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
import { useSubjects } from '@/lib/api/hooks/academic';
import { useClasses } from '@/lib/api/hooks/classes';
import { useTranslations } from 'next-intl';
import ConfirmModal from '../../_components/ConfirmModal';
import { useUpdateUser, useUpdateUserStatus, useResetPassword, useDeleteUser } from '@/lib/api/hooks/users';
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
  const t = useTranslations('Admin.UserDetailPanel');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { data: subjectsRes } = useSubjects(1, 100);
  const subjects = subjectsRes?.data || [];

  const available = useMemo(
    () =>
      subjects.filter(
        (s) =>
          !assigned.includes(s.code) &&
          (s.code.toLowerCase().includes(query.toLowerCase()) ||
            s.name.toLowerCase().includes(query.toLowerCase())),
      ),
    [assigned, query, subjects],
  );

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((p) => !p)}
        className="flex items-center gap-2 px-4 py-2.5 border border-dashed border-accent/40 text-accent text-sm font-semibold rounded-2xl hover:bg-accent/5 trans-all w-full justify-center"
      >
        <PiPlus size={16} /> {label ?? t('addSubject')} <PiCaretDown size={14} className={clsx("trans-all", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 bottom-full mb-2 bg-surface-card border border-surface-border rounded-2xl shadow-2xl z-50 overflow-hidden animate-fade-in-up">
          <div className="p-3 border-b border-surface-border">
            <div className="flex items-center gap-2 bg-surface-input rounded-xl px-3 py-2">
              <PiMagnifyingGlass size={14} className="text-text-muted" />
              <input
                type="text"
                placeholder={t('searchSubjectPlaceholder')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-sm text-text-primary flex-1"
                autoFocus
              />
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto custom-scrollbar">
            {available.length === 0 ? (
              <p className="px-4 py-3 text-xs text-text-muted text-center">{t('noMatchingSubjects')}</p>
            ) : (
              available.map((sub) => (
                <button
                  key={sub.code}
                  onClick={() => { onAdd(sub.code); setQuery(""); }}
                  className="flex items-center justify-between w-full px-4 py-2.5 text-left hover:bg-accent/5 trans-all group"
                >
                  <div>
                    <span className="text-sm font-semibold text-text-primary">{sub.code}</span>
                    <span className="text-xs text-text-muted ml-2">{sub.name}</span>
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
function TabInfo({ user, editName, setEditName, onAction }: { user: User, editName: string, setEditName: (v: string) => void, onAction: (type: 'lock' | 'reset' | 'delete-face' | 'delete-user', title: string, message: string) => void }) {
  const tAdmin = useTranslations('Admin');
  const t = useTranslations('Admin.UserDetailPanel');
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Left: Info */}
      <div className="space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-surface-input rounded-2xl p-4 text-center">
            <PiUserFocus size={20} className={clsx("mx-auto mb-1", user.hasFaceRegistered ? "text-emerald-500" : "text-slate-400")} />
            <p className="text-lg font-bold text-text-primary">
              {user.hasFaceRegistered ? t('hasFaceData') : t('noFaceData')}
            </p>
            <p className="text-[10px] text-text-muted uppercase font-semibold">{t('faceData')}</p>
          </div>
        </div>

        {/* Edit Name */}
        <div>
          <label className="block text-xs uppercase text-text-muted font-semibold tracking-wider mb-2">
            {tAdmin("fullName")}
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
            {user.role === "lecturer" ? t("lecturerId") : t("studentId")}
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
        <h3 className="text-xs uppercase text-text-muted font-semibold tracking-wider">{t('actions')}</h3>
        <button 
          onClick={() => onAction('reset', t('resetPasswordConfirmTitle'), t('resetPasswordConfirmMsg').replace('{name}', user.fullName))}
          className="w-full flex items-center gap-3 px-4 py-3 bg-surface-input hover:bg-amber-500/10 border border-surface-border rounded-2xl trans-all group"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center group-hover:bg-amber-500/20 trans-all">
            <PiKey size={18} className="text-amber-600" />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-text-primary">{t('resetPassword')}</p>
            <p className="text-[11px] text-text-muted">{t('resetPasswordDesc')}</p>
          </div>
        </button>
        <button
          onClick={() => {
            const title = user.isActive ? t('lockAccount') : t('reactivateAccount');
            const message = user.isActive 
              ? t('lockAccountConfirmMsg').replace('{name}', user.fullName)
              : t('reactivateAccountConfirmMsg').replace('{name}', user.fullName);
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
              {user.isActive ? t("lockAccount") : t("reactivate")}
            </p>
            <p className="text-[11px] text-text-muted">
              {user.isActive
                ? t("blockUserDesc")
                : t("allowLoginDesc")}
            </p>
          </div>
        </button>
        {user.role === 'student' && (
          <button
            onClick={() => onAction('delete-face', t('deleteFaceData'), t('deleteFaceDataConfirmMsg', { name: user.fullName }))}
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
                {t('deleteFaceData')}
              </p>
              <p className="text-[11px] text-text-muted opacity-80">
                {t('deleteFaceDataDesc')}
              </p>
            </div>
          </button>
        )}
        <button
          onClick={() => onAction('delete-user', t('deleteUserConfirmTitle'), t('deleteUserConfirmMsg', { name: user.fullName }))}
          className="w-full flex items-center gap-3 px-4 py-3 bg-red-500/5 hover:bg-red-500/15 border border-red-500/20 rounded-2xl trans-all group"
        >
          <div className="w-9 h-9 rounded-xl flex items-center justify-center trans-all bg-red-500/10 group-hover:bg-red-500/20">
            <PiTrash size={18} className="text-red-500" />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-red-500">
              {t('deleteUser')}
            </p>
            <p className="text-[11px] text-text-muted">
              {t('deleteUserDesc')}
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
  const tAdmin = useTranslations('Admin');
  const t = useTranslations('Admin.UserDetailPanel');

  const filters: { lecturerId?: string, studentId?: string } = {};
  if (user.role === 'lecturer') {
    filters.lecturerId = user.userId;
  } else if (user.role === 'student') {
    filters.studentId = user.userId;
  }

  const { data, isLoading, isError } = useClasses(1, 100, filters);
  const classes = data?.data || [];

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="text-center py-8 text-text-muted text-sm border border-dashed border-surface-border rounded-2xl">
          {tAdmin('loading') || 'Đang tải...'}
        </div>
      </div>
    );
  }

  if (isError || classes.length === 0) {
    return (
      <div className="space-y-4">
        <div className="text-center py-8 text-text-muted text-sm border border-dashed border-surface-border rounded-2xl">
          {user.role === 'student' ? t('noSubjectDataStudent') : t('noSubjectDataLecturer')}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {classes.map((cls) => (
        <div key={cls.sectionId} className="p-4 border border-surface-border rounded-2xl flex items-center justify-between">
          <div>
            <p className="font-bold text-text-primary text-[15px]">{cls.subject.name}</p>
            <p className="text-sm text-text-secondary mt-1">{cls.subject.code} - {cls.semester.semesterName}</p>
          </div>
          {user.role === 'student' && (
            <div className="text-right">
              <p className="text-sm font-medium text-text-secondary">{tAdmin('lecturer')}</p>
              <p className="text-[13px] text-text-muted mt-1">{cls.lecturer.fullName}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ─── Tab: Lịch sử ─── */
function TabHistory({ user }: { user: User }) {
  const t = useTranslations('Admin.UserDetailPanel');
  
  return (
    <div className="flex flex-col items-center justify-center py-16 text-text-muted border border-dashed border-surface-border rounded-2xl">
      <PiClockCounterClockwise size={32} className="mb-3 opacity-40" />
      <p className="text-sm">{t('noActivityLog')}</p>
    </div>
  );
}

/* ─── Main Modal ─── */
export default function UserDetailPanel({
  user, isOpen, editName, setEditName, editSubjects,
  addSubject, removeSubject, onClose,
}: Props) {
  const tAdmin = useTranslations('Admin');
  const t = useTranslations('Admin.UserDetailPanel');
  const [activeTab, setActiveTab] = useState<TabKey>('info');
  
  const { mutateAsync: updateUser, isPending: isUpdating } = useUpdateUser();
  const { mutateAsync: updateStatus, isPending: isUpdatingStatus } = useUpdateUserStatus();
  const { mutateAsync: resetPassword, isPending: isResetting } = useResetPassword();
  const { mutateAsync: deleteBiometric, isPending: isDeletingFace } = useDeleteBiometricData();
  const { mutateAsync: deleteUser, isPending: isDeletingUser } = useDeleteUser();

  /* ─── Tab definitions ─── */
  const TABS = useMemo(() => [
    { key: 'info' as TabKey, label: t('tabInfo'), icon: PiUser },
    { key: 'subjects' as TabKey, label: t('tabSubjects'), icon: PiBookOpen },
    { key: 'history' as TabKey, label: tAdmin('history'), icon: PiClockCounterClockwise },
  ], [t, tAdmin]);

  // Reset tab when a new user is opened
  const handleClose = () => {
    onClose();
    setTimeout(() => setActiveTab('info'), 300);
  };

  const [confirmAction, setConfirmAction] = useState<{ type: 'lock' | 'reset' | 'delete-face' | 'delete-user' | null, title: string, message: string }>({ type: null, title: '', message: '' });

  const handleConfirm = async () => {
    if (!user) return;
    try {
      if (confirmAction.type === 'lock') {
        await updateStatus({ id: user.userId, isActive: !user.isActive });
        toast.success(user.isActive ? t("lockSuccess") : t("reactivateSuccess"));
      } else if (confirmAction.type === 'reset') {
        const res = await resetPassword(user.userId);
        if (res.temporaryPassword) {
           toast.success(`${t('newPasswordPrefix')}${res.temporaryPassword}`, { duration: 10000 });
        } else {
           toast.success(t("resetPasswordSuccess"));
        }
      } else if (confirmAction.type === 'delete-face') {
        await deleteBiometric(user.userId);
        toast.success(t('deleteFaceSuccess'));
      } else if (confirmAction.type === 'delete-user') {
        await deleteUser(user.userId);
        toast.success(t('deleteUserSuccess'));
      }
      setConfirmAction({ type: null, title: '', message: '' });
      onClose(); // Đóng modal để UI cập nhật lại (hoặc có thể giữ modal và chỉ refetch)
    } catch (err: any) {
      toast.error(err?.message || t("errorOccurred"));
    }
  };
  
  const handleSaveChanges = async () => {
    if (!user) return;
    if (editName !== user.fullName) {
      try {
        await updateUser({ id: user.userId, data: { fullName: editName } });
        toast.success(t("updateSuccess"));
        onClose();
      } catch (err: any) {
        toast.error(err?.message || t("errorOccurred"));
      }
    }
  };

  return (
    <>
      <ConfirmModal
        isOpen={confirmAction.type !== null}
        title={confirmAction.title}
        message={confirmAction.message}
        type={confirmAction.type === 'lock' ? 'lock' : confirmAction.type === 'delete-user' ? 'delete' : 'warning'}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmAction({ type: null, title: '', message: '' })}
        confirmText={confirmAction.type === 'lock' && user?.isActive === false ? t('reactivate') : undefined}
      />
      {/* Overlay */}
      <div
        className={clsx(
          "fixed inset-0 bg-black/50 backdrop-blur-sm z-[90] trans-all",
          isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        )}
        onClick={handleClose}
      />

      {/* Centered Modal */}
      <div
        className={clsx(
          "fixed inset-0 z-[100] flex items-center justify-center p-4 trans-all",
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
                      {tAdmin(user.role)}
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
                  {tAdmin("cancel")}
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
                  <PiFloppyDisk size={16} /> {isUpdating ? t('saving') : tAdmin("saveChanges")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
