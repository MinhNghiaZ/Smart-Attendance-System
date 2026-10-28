"use client";
import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  PiX, PiKey, PiShieldCheck, PiShieldSlash,
  PiUserFocus, PiBookOpen,
  PiTrash, PiFloppyDisk,
  PiUser,
  PiClockCounterClockwise,
  PiCheckCircle,
  PiWarningCircle,
  PiCamera,
  PiSignIn,
  PiGear,
  PiDeviceMobile,
  PiDesktop,
  PiGlobe,
  PiArrowSquareOut,
} from 'react-icons/pi';
import clsx from 'clsx';
import type { User } from '@/lib/types/api';
import { useClasses } from '@/lib/api/hooks/classes';
import { useAuditLogs, type ActivityCategory } from '@/lib/api/hooks/audit-logs';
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
  onClose: () => void;
}

type TabKey = 'info' | 'subjects' | 'history';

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
          {user.role === 'student' ? (
            <div className="bg-surface-input rounded-2xl p-4 text-center">
              <PiUserFocus size={20} className={clsx("mx-auto mb-1", user.hasFaceRegistered ? "text-emerald-500" : "text-slate-400")} />
              <p className="text-lg font-bold text-text-primary">
                {user.hasFaceRegistered ? t('hasFaceData') : t('noFaceData')}
              </p>
              <p className="text-[10px] text-text-muted uppercase font-semibold">{t('faceData')}</p>
            </div>
          ) : (
            <div className="bg-surface-input rounded-2xl p-4 text-center">
              <PiShieldCheck size={20} className={clsx("mx-auto mb-1", user.isActive ? "text-emerald-500" : "text-slate-400")} />
              <p className="text-lg font-bold text-text-primary">
                {user.isActive ? tAdmin('active') : tAdmin('inactive')}
              </p>
              <p className="text-[10px] text-text-muted uppercase font-semibold">{tAdmin('status')}</p>
            </div>
          )}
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
function TabSubjects({ user }: { user: User }) {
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

const KNOWN_ACTION_TYPES = new Set([
  'AUTH_LOGIN',
  'AUTH_LOGIN_FAILED',
  'AUTH_LOGOUT',
  'PASSWORD_CHANGE',
  'PASSWORD_RESET',
  'ATTENDANCE_CHECKIN',
  'ATTENDANCE_CHECKIN_FAILED',
  'ATTENDANCE_MANUAL',
  'ATTENDANCE_OVERRIDE',
  'ATTENDANCE_BATCH_OVERRIDE',
  'SESSION_CONTROLS_UPDATE',
  'SESSION_START',
  'SESSION_RESCHEDULE',
  'SESSION_CANCEL',
  'SESSION_MAKEUP_CREATE',
  'BIOMETRIC_REGISTER',
  'BIOMETRIC_DELETE',
  'USER_CREATE',
  'STUDENT_ACCOUNT_CREATE',
  'USER_UPDATE',
  'USER_DEACTIVATE',
  'USER_REACTIVATE',
  'USER_DELETE',
  'CLASS_SECTION_CREATE',
  'CLASS_SECTION_UPDATE',
  'CLASS_SECTION_DELETE',
  'ENROLLMENT_BATCH_ADD',
  'STUDENT_IMPORT_EXCEL',
  'ENROLLMENT_REMOVE',
  'STUDENT_ENROLLED',
  'LECTURER_SECTION_ASSIGNED',
  'ROOM_CREATE',
  'ROOM_UPDATE',
  'ROOM_DELETE',
  'NETWORK_CREATE',
  'NETWORK_UPDATE',
  'NETWORK_DELETE',
  'SUBJECT_CREATE',
  'SUBJECT_UPDATE',
  'SUBJECT_DELETE',
  'SEMESTER_CREATE',
  'SEMESTER_UPDATE',
  'SEMESTER_DELETE',
  'SECTION_SCHEDULE_CREATE',
  'SECTION_SCHEDULE_UPDATE',
  'SECTION_SCHEDULE_DELETE',
  'CLASS_SESSION_GENERATE',
  'CONFIG_UPDATE',
  'ACCOUNT_INITIALIZED',
]);

/* ─── Tab: Lịch sử hoạt động của riêng người dùng ─── */
function TabHistory({ user, onClose }: { user: User; onClose: () => void }) {
  const t = useTranslations('Admin.UserDetailPanel');
  const tLogs = useTranslations('Admin.LogsPage');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ActivityCategory>('all');

  // Strict per-user query: passes actorId = user.userId
  const { data, isLoading } = useAuditLogs(
    {
      actorId: user.userId,
      category: categoryFilter,
      limit: 50,
    },
    Boolean(user?.userId)
  );

  // Double-guard client-side: only display records belonging strictly to user.userId
  const userLogs = useMemo(() => {
    const raw = data?.data ?? [];
    return raw.filter((item) => item.actor.userId === user.userId);
  }, [data, user.userId]);

  const formatTs = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())} • ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  };

  const getTranslatedAction = (actionType: string, status: string, fallback: string) => {
    const rawKey =
      status === 'failed' && actionType === 'AUTH_LOGIN'
        ? 'AUTH_LOGIN_FAILED'
        : status === 'failed' && actionType === 'ATTENDANCE_CHECKIN'
          ? 'ATTENDANCE_CHECKIN_FAILED'
          : actionType;
    if (KNOWN_ACTION_TYPES.has(rawKey)) {
      return tLogs(`actions.${rawKey}` as Parameters<typeof tLogs>[0]);
    }
    return fallback;
  };

  const getCategoryIcon = (cat: ActivityCategory) => {
    switch (cat) {
      case 'attendance':
        return { icon: PiCheckCircle, cls: 'bg-emerald-500/10 text-emerald-600' };
      case 'face':
        return { icon: PiCamera, cls: 'bg-violet-500/10 text-violet-600' };
      case 'login':
        return { icon: PiSignIn, cls: 'bg-sky-500/10 text-sky-600' };
      case 'enrollment':
        return { icon: PiBookOpen, cls: 'bg-amber-500/10 text-amber-600' };
      default:
        return { icon: PiGear, cls: 'bg-slate-500/10 text-slate-600' };
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Filter Bar & Link to Full Log Page */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-surface-border">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { key: 'all', label: tLogs('catAll') },
              { key: 'attendance', label: tLogs('catAttendance') },
              { key: 'face', label: tLogs('catFace') },
              { key: 'login', label: tLogs('catLogin') },
              { key: 'enrollment', label: tLogs('catEnrollment') },
              { key: 'system', label: tLogs('catSystem') },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setCategoryFilter(f.key)}
              className={clsx(
                'px-3 py-1.5 rounded-xl text-xs font-semibold trans-all cursor-pointer',
                categoryFilter === f.key
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-surface-input text-text-secondary hover:text-text-primary'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Link
          href={`/admin/logs?actorId=${encodeURIComponent(user.userId)}&actorName=${encodeURIComponent(user.fullName)}`}
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
        >
          {t('viewInLogsPage')}
          <PiArrowSquareOut size={14} />
        </Link>
      </div>

      {/* Activity List */}
      {isLoading ? (
        <div className="space-y-3 py-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-surface-input animate-pulse" />
          ))}
        </div>
      ) : userLogs.length === 0 ? (
        <div className="text-center py-10 text-text-muted text-sm border border-dashed border-surface-border rounded-2xl">
          <PiClockCounterClockwise size={28} className="mx-auto mb-2 opacity-40" />
          {t('noUserActivity', { name: user.fullName })}
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
          {userLogs.map((log) => {
            const { icon: Icon, cls } = getCategoryIcon(log.category);
            const isMobile =
              log.deviceInfo.toLowerCase().includes('mobile') ||
              log.deviceInfo.toLowerCase().includes('iphone') ||
              log.deviceInfo.toLowerCase().includes('android');

            return (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl bg-surface-input/70 border border-surface-border flex items-start justify-between gap-3 hover:border-emerald-500/30 trans-all"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={clsx('w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5', cls)}>
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-bold text-text-primary">
                        {getTranslatedAction(log.actionType, log.status, log.actionLabel)}
                      </p>
                      {log.subjectCode && (
                        <span className="px-2 py-0.5 rounded-md bg-surface-card border border-surface-border text-[10px] font-mono font-bold text-text-secondary">
                          {log.subjectCode}
                        </span>
                      )}
                      {log.roomName && (
                        <span className="px-2 py-0.5 rounded-md bg-surface-card border border-surface-border text-[10px] font-semibold text-text-secondary">
                          {tLogs('roomPrefix')} {log.roomName}
                        </span>
                      )}
                      <span
                        className={clsx(
                          'px-2 py-0.5 rounded-md text-[10px] font-semibold',
                          log.method === 'SELF_CHECKIN'
                            ? 'bg-teal-500/10 text-teal-600'
                            : log.method === 'MANUAL'
                              ? 'bg-orange-500/10 text-orange-600'
                              : 'bg-slate-500/10 text-slate-600'
                        )}
                      >
                        {log.method === 'SELF_CHECKIN'
                          ? tLogs('methodAuto')
                          : log.method === 'MANUAL'
                            ? tLogs('methodManual')
                            : tLogs('methodSystem')}
                      </span>
                      {log.status === 'failed' && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 text-[10px] font-semibold">
                          <PiWarningCircle size={11} /> {tLogs('statusFailed')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-[10px] text-text-muted flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        {isMobile ? <PiDeviceMobile size={12} /> : <PiDesktop size={12} />}
                        {log.deviceInfo}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <PiGlobe size={12} />
                        {log.ipAddress.replace(/^::ffff:/i, '')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[11px] font-medium text-text-secondary whitespace-nowrap">
                    {formatTs(log.timestamp)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─── Main Modal ─── */
export default function UserDetailPanel({
  user, isOpen, editName, setEditName, onClose,
}: Props) {
  const tAdmin = useTranslations('Admin');
  const t = useTranslations('Admin.UserDetailPanel');
  const [activeTab, setActiveTab] = useState<TabKey>('info');
  
  const { mutateAsync: updateUser, isPending: isUpdating } = useUpdateUser();
  const { mutateAsync: updateStatus } = useUpdateUserStatus();
  const { mutateAsync: resetPassword } = useResetPassword();
  const { mutateAsync: deleteBiometric } = useDeleteBiometricData();
  const { mutateAsync: deleteUser } = useDeleteUser();

  /* ─── Tab definitions ─── */
  const TABS = useMemo(() => {
    const base: { key: TabKey; label: string; icon: typeof PiUser }[] = [
      { key: 'info', label: t('tabInfo'), icon: PiUser },
    ];
    if (user?.role !== 'admin') {
      base.push({ key: 'subjects', label: t('tabSubjects'), icon: PiBookOpen });
    }
    base.push({ key: 'history', label: t('tabHistory'), icon: PiClockCounterClockwise });
    return base;
  }, [t, user?.role]);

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
      onClose();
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
                  <TabSubjects user={user} />
                )}
                {activeTab === 'history' && (
                  <TabHistory user={user} onClose={handleClose} />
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
