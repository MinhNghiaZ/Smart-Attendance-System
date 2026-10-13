"use client";

import { useState, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  PiClockCounterClockwise,
  PiMagnifyingGlass,
  PiDownloadSimple,
  PiArrowsClockwise,
  PiCheckCircle,
  PiWarningCircle,
  PiDeviceMobile,
  PiDesktop,
  PiShieldCheck,
  PiUserCircle,
  PiChalkboardTeacher,
  PiStudent,
  PiX,
  PiFunnel,
  PiCaretLeft,
  PiCaretRight,
  PiGlobe,
  PiCamera,
  PiSignIn,
  PiBookOpen,
  PiGear,
  PiSparkle,
  PiHandTap,
} from 'react-icons/pi';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import {
  useAuditLogs,
  type ActivityCategory,
  type ActivityMethod,
  type AuditLogItem,
} from '@/lib/api/hooks/audit-logs';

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

export default function AdminActivityLogsPage() {
  const t = useTranslations('Admin.LogsPage');
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialActorId = searchParams.get('actorId') || '';
  const initialActorName = searchParams.get('actorName') || '';

  const [search, setSearch] = useState('');
  const [actorIdFilter, setActorIdFilter] = useState(initialActorId);
  const [actorNameBanner, setActorNameBanner] = useState(initialActorName);
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'lecturer' | 'student'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ActivityCategory>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | ActivityMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);

  const limit = 15;

  const queryParams = useMemo(
    () => ({
      search: search.trim() || undefined,
      actorId: actorIdFilter || undefined,
      role: roleFilter,
      category: categoryFilter,
      method: methodFilter,
      status: statusFilter,
      from: fromDate || undefined,
      to: toDate || undefined,
      page,
      limit,
    }),
    [search, actorIdFilter, roleFilter, categoryFilter, methodFilter, statusFilter, fromDate, toDate, page]
  );

  const { data, isLoading, isFetching, refetch } = useAuditLogs(queryParams);

  const handleRefresh = async () => {
    try {
      const result = await refetch();
      if (result.isError) {
        toast.error(t('refreshError'));
        return;
      }
      toast.success(t('refreshSuccess'));
      setJustRefreshed(true);
      setTimeout(() => setJustRefreshed(false), 2500);
    } catch {
      toast.error(t('refreshError'));
    }
  };

  const logs = data?.data ?? [];
  const meta = data?.meta ?? {
    total: 0,
    page: 1,
    limit,
    totalPages: 1,
  };

  const getTranslatedActionLabel = (item: AuditLogItem) => {
    const rawKey =
      item.status === 'failed' && item.actionType === 'AUTH_LOGIN'
        ? 'AUTH_LOGIN_FAILED'
        : item.status === 'failed' && item.actionType === 'ATTENDANCE_CHECKIN'
          ? 'ATTENDANCE_CHECKIN_FAILED'
          : item.actionType;

    if (KNOWN_ACTION_TYPES.has(rawKey)) {
      return t(`actions.${rawKey}` as Parameters<typeof t>[0]);
    }
    return item.actionLabel;
  };

  const formatTimestamp = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { timeStr: '—', dateStr: '—', relStr: '' };
    const pad = (n: number) => String(n).padStart(2, '0');
    const timeStr = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const dateStr = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;

    const diffMs = Date.now() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    let relStr = '';
    if (diffMin < 1) relStr = t('justNow');
    else if (diffMin < 60) relStr = t('minutesAgo', { count: diffMin });
    else if (diffMin < 1440) relStr = t('hoursAgo', { count: Math.floor(diffMin / 60) });
    else relStr = t('daysAgo', { count: Math.floor(diffMin / 1440) });

    return { timeStr, dateStr, relStr };
  };

  const cleanIp = (ip: string) => ip.replace(/^::ffff:/i, '');

  const clearActorFilter = () => {
    setActorIdFilter('');
    setActorNameBanner('');
    setPage(1);
    router.replace('/admin/logs');
  };

  const resetAllFilters = () => {
    setSearch('');
    setActorIdFilter('');
    setActorNameBanner('');
    setRoleFilter('all');
    setCategoryFilter('all');
    setMethodFilter('all');
    setStatusFilter('all');
    setFromDate('');
    setToDate('');
    setPage(1);
    router.replace('/admin/logs');
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(t('excelSheetName'));

      ws.columns = [
        { header: t('colTime'), key: 'timestamp', width: 22 },
        { header: t('colActor'), key: 'fullName', width: 26 },
        { header: 'ID / Username', key: 'username', width: 18 },
        { header: 'Role', key: 'role', width: 16 },
        { header: t('colAction'), key: 'actionLabel', width: 36 },
        { header: t('colMethod'), key: 'method', width: 18 },
        { header: t('colDeviceIp'), key: 'deviceInfo', width: 32 },
        { header: 'IP Address', key: 'ipAddress', width: 18 },
        { header: t('colStatus'), key: 'status', width: 15 },
      ];

      ws.getRow(1).font = { bold: true };

      for (const item of logs) {
        const { timeStr, dateStr } = formatTimestamp(item.timestamp);
        ws.addRow({
          timestamp: `${dateStr} ${timeStr}`,
          fullName: item.actor.fullName,
          username: item.actor.username,
          role:
            item.actor.role === 'admin'
              ? t('roleAdmin')
              : item.actor.role === 'lecturer'
                ? t('roleLecturer')
                : t('roleStudent'),
          actionLabel: getTranslatedActionLabel(item),
          method:
            item.method === 'SELF_CHECKIN'
              ? t('methodAuto')
              : item.method === 'MANUAL'
                ? t('methodManual')
                : t('methodSystem'),
          deviceInfo: item.deviceInfo,
          ipAddress: cleanIp(item.ipAddress),
          status: item.status === 'success' ? t('statusSuccess') : t('statusFailed'),
        });
      }

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `EIU_Activity_Logs_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t('exportSuccess'));
    } catch {
      toast.error(t('exportError'));
    } finally {
      setIsExporting(false);
    }
  };

  const getRoleBadge = (role: 'admin' | 'lecturer' | 'student') => {
    if (role === 'admin') {
      return {
        label: t('roleAdmin'),
        icon: PiShieldCheck,
        cls: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
      };
    }
    if (role === 'lecturer') {
      return {
        label: t('roleLecturer'),
        icon: PiChalkboardTeacher,
        cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
      };
    }
    return {
      label: t('roleStudent'),
      icon: PiStudent,
      cls: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    };
  };

  const getCategoryBadge = (cat: ActivityCategory) => {
    switch (cat) {
      case 'attendance':
        return {
          label: t('catAttendance'),
          icon: PiCheckCircle,
          cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        };
      case 'face':
        return {
          label: t('catFace'),
          icon: PiCamera,
          cls: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
        };
      case 'login':
        return {
          label: t('catLogin'),
          icon: PiSignIn,
          cls: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
        };
      case 'enrollment':
        return {
          label: t('catEnrollment'),
          icon: PiBookOpen,
          cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
        };
      default:
        return {
          label: t('catSystem'),
          icon: PiGear,
          cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400',
        };
    }
  };

  const getMethodBadge = (method: ActivityMethod) => {
    if (method === 'SELF_CHECKIN') {
      return {
        label: t('methodAuto'),
        icon: PiSparkle,
        cls: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
      };
    }
    if (method === 'MANUAL') {
      return {
        label: t('methodManual'),
        icon: PiHandTap,
        cls: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20',
      };
    }
    return {
      label: t('methodSystem'),
      icon: PiGear,
      cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
    };
  };

  return (
    <div className="h-full flex flex-col gap-5 relative">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 shrink-0">
              <PiClockCounterClockwise size={22} />
            </div>
            <div>
              <h1 className="font-heading text-2xl font-bold text-text-primary tracking-tight">
                {t('title')}
              </h1>
              <p className="text-xs text-text-muted mt-0.5">{t('subtitle')}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {justRefreshed && !isFetching && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold animate-fade-in">
              <PiCheckCircle size={13} className="shrink-0" />
              {t('refreshedBadge')}
            </span>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-surface-border bg-surface-card text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-card-hover trans-all cursor-pointer disabled:opacity-50"
          >
            <PiArrowsClockwise size={16} className={clsx(isFetching && 'animate-spin')} />
            {isFetching ? t('refreshing') : t('refresh')}
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || logs.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white trans-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer disabled:opacity-50"
            style={{
              background: 'linear-gradient(135deg, #10b981, #059669)',
            }}
          >
            <PiDownloadSimple size={16} />
            {isExporting ? t('exporting') : t('exportExcel')}
          </button>
        </div>
      </div>

      {/* ─── Active User Filter Banner (when navigated from UserDetailPanel) ─── */}
      {actorIdFilter && (
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 shrink-0">
          <div className="flex items-center gap-2.5 text-xs">
            <PiUserCircle size={18} className="shrink-0" />
            <span>
              {t('userFilterLabel')}{' '}
              <strong className="font-bold">{actorNameBanner || actorIdFilter}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={clearActorFilter}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-xs font-semibold trans-all cursor-pointer"
          >
            <PiX size={13} />
            {t('clearUserFilter')}
          </button>
        </div>
      )}

      {/* ─── Filter Bar ─── */}
      <div className="bg-surface-card border border-surface-border rounded-2xl p-3.5 space-y-2.5 shrink-0">
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px]">
            <PiMagnifyingGlass
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('searchPlaceholder')}
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-surface-input border border-surface-border text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-emerald-500 trans-all"
            />
            {search && (
              <button
                type="button"
                aria-label={t('resetFilters')}
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              >
                <PiX size={14} />
              </button>
            )}
          </div>

          {/* Role Filter Pills */}
          <div className="flex items-center gap-1 bg-surface-input p-1 rounded-xl border border-surface-border overflow-x-auto">
            {(
              [
                { key: 'all', label: t('roleAll') },
                { key: 'student', label: t('roleStudent') },
                { key: 'lecturer', label: t('roleLecturer') },
                { key: 'admin', label: t('roleAdmin') },
              ] as const
            ).map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => {
                  setRoleFilter(r.key);
                  setPage(1);
                }}
                className={clsx(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap trans-all cursor-pointer',
                  roleFilter === r.key
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: Category Pills + Method + Status + Date Range */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-surface-border">
          {/* Category Tabs */}
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                { key: 'all', label: t('catAll') },
                { key: 'attendance', label: t('catAttendance') },
                { key: 'face', label: t('catFace') },
                { key: 'login', label: t('catLogin') },
                { key: 'enrollment', label: t('catEnrollment') },
                { key: 'system', label: t('catSystem') },
              ] as const
            ).map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => {
                  setCategoryFilter(c.key);
                  setPage(1);
                }}
                className={clsx(
                  'px-2.5 py-1 rounded-lg text-xs font-semibold trans-all cursor-pointer',
                  categoryFilter === c.key
                    ? 'bg-accent/15 text-accent border border-accent/30'
                    : 'bg-surface-input text-text-secondary hover:text-text-primary border border-transparent'
                )}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Method + Status + Date Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value as 'all' | ActivityMethod);
                setPage(1);
              }}
              className="px-2.5 py-1 rounded-lg bg-surface-input border border-surface-border text-xs font-medium text-text-primary focus:outline-none focus:border-emerald-500"
            >
              <option value="all">{t('methodAll')}</option>
              <option value="SELF_CHECKIN">{t('methodAuto')}</option>
              <option value="MANUAL">{t('methodManual')}</option>
              <option value="SYSTEM">{t('methodSystem')}</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'success' | 'failed');
                setPage(1);
              }}
              className="px-2.5 py-1 rounded-lg bg-surface-input border border-surface-border text-xs font-medium text-text-primary focus:outline-none focus:border-emerald-500"
            >
              <option value="all">{t('statusAll')}</option>
              <option value="success">{t('statusSuccess')}</option>
              <option value="failed">{t('statusFailed')}</option>
            </select>

            <div className="flex items-center gap-1 text-xs text-text-muted">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                className="px-2 py-1 rounded-lg bg-surface-input border border-surface-border text-xs text-text-primary focus:outline-none focus:border-emerald-500"
                title={t('fromDateTitle')}
              />
              <span>–</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                className="px-2 py-1 rounded-lg bg-surface-input border border-surface-border text-xs text-text-primary focus:outline-none focus:border-emerald-500"
                title={t('toDateTitle')}
              />
            </div>

            {(search ||
              actorIdFilter ||
              roleFilter !== 'all' ||
              categoryFilter !== 'all' ||
              methodFilter !== 'all' ||
              statusFilter !== 'all' ||
              fromDate ||
              toDate) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-500/10 trans-all cursor-pointer"
              >
                <PiFunnel size={13} />
                {t('resetFilters')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ─── Activity Logs Table (No Detail Column) ─── */}
      <div className="bg-surface-card border border-surface-border rounded-2xl overflow-hidden shadow-xs flex-1 flex flex-col min-h-0">
        <div className="overflow-auto flex-1 custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-surface-card border-b border-surface-border">
              <tr className="bg-surface-input/60 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                <th className="py-3 px-4 whitespace-nowrap">{t('colTime')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('colActor')}</th>
                <th className="py-3 px-4">{t('colAction')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('colMethod')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('colDeviceIp')}</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">{t('colStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border text-sm">
              {isLoading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-4">
                      <div className="h-4 w-20 bg-surface-input rounded-md mb-1" />
                      <div className="h-3 w-16 bg-surface-input rounded-md" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 w-36 bg-surface-input rounded-md mb-1" />
                      <div className="h-3 w-24 bg-surface-input rounded-md" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 w-48 bg-surface-input rounded-md mb-1" />
                      <div className="h-3 w-32 bg-surface-input rounded-md" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-6 w-24 bg-surface-input rounded-lg" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 w-32 bg-surface-input rounded-md mb-1" />
                      <div className="h-3 w-24 bg-surface-input rounded-md" />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="h-6 w-20 bg-surface-input rounded-lg ml-auto" />
                    </td>
                  </tr>
                ))
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-text-muted">
                    <PiClockCounterClockwise size={36} className="mx-auto mb-2 opacity-40" />
                    <p className="font-semibold text-text-secondary">{t('noLogsFound')}</p>
                    <p className="text-xs mt-1">{t('noLogsHint')}</p>
                  </td>
                </tr>
              ) : (
                logs.map((item) => {
                  const { timeStr, dateStr, relStr } = formatTimestamp(item.timestamp);
                  const roleBadge = getRoleBadge(item.actor.role);
                  const RoleIcon = roleBadge.icon;
                  const catBadge = getCategoryBadge(item.category);
                  const CatIcon = catBadge.icon;
                  const methodBadge = getMethodBadge(item.method);
                  const MethodIcon = methodBadge.icon;
                  const isMobileDevice =
                    item.deviceInfo.toLowerCase().includes('mobile') ||
                    item.deviceInfo.toLowerCase().includes('iphone') ||
                    item.deviceInfo.toLowerCase().includes('android');

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-surface-card-hover/60 trans-all group"
                    >
                      {/* Timestamp */}
                      <td className="py-3 px-4 whitespace-nowrap align-middle">
                        <div className="font-mono font-bold text-text-primary text-xs">
                          {timeStr}
                        </div>
                        <div className="text-[11px] text-text-muted mt-0.5">
                          {dateStr} • <span className="text-emerald-600 font-medium">{relStr}</span>
                        </div>
                      </td>

                      {/* Actor */}
                      <td className="py-3 px-4 whitespace-nowrap align-middle">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActorIdFilter(item.actor.userId);
                              setActorNameBanner(item.actor.fullName);
                              setPage(1);
                            }}
                            title={item.actor.fullName}
                            className="w-8 h-8 rounded-xl bg-surface-input border border-surface-border flex items-center justify-center font-bold text-xs text-text-secondary hover:border-emerald-500 hover:text-emerald-600 trans-all shrink-0 cursor-pointer"
                          >
                            {item.actor.fullName.charAt(0).toUpperCase()}
                          </button>
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setActorIdFilter(item.actor.userId);
                                setActorNameBanner(item.actor.fullName);
                                setPage(1);
                              }}
                              className="font-semibold text-text-primary hover:text-emerald-600 trans-all text-left text-xs block cursor-pointer"
                            >
                              {item.actor.fullName}
                            </button>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] font-mono text-text-muted">
                                {item.actor.username}
                              </span>
                              <span
                                className={clsx(
                                  'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border',
                                  roleBadge.cls
                                )}
                              >
                                <RoleIcon size={11} />
                                {roleBadge.label}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Action (Clean without verbose detail line) */}
                      <td className="py-3 px-4 align-middle">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span
                            className={clsx(
                              'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold',
                              catBadge.cls
                            )}
                          >
                            <CatIcon size={12} />
                            {catBadge.label}
                          </span>
                          {item.subjectCode && (
                            <span className="px-2 py-0.5 rounded-md bg-surface-input border border-surface-border text-[10px] font-mono font-bold text-text-secondary">
                              {item.subjectCode}
                            </span>
                          )}
                          {item.roomName && (
                            <span className="px-2 py-0.5 rounded-md bg-surface-input border border-surface-border text-[10px] font-semibold text-text-secondary">
                              {t('roomPrefix')} {item.roomName}
                            </span>
                          )}
                          {typeof item.confidence === 'number' && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">
                              {t('aiConfidence')}: {(item.confidence * 100).toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-text-primary text-xs">
                          {getTranslatedActionLabel(item)}
                        </p>
                      </td>

                      {/* Method */}
                      <td className="py-3 px-4 whitespace-nowrap align-middle">
                        <span
                          className={clsx(
                            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border',
                            methodBadge.cls
                          )}
                        >
                          <MethodIcon size={13} />
                          {methodBadge.label}
                        </span>
                      </td>

                      {/* Device & Network */}
                      <td className="py-3 px-4 whitespace-nowrap align-middle">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-text-primary">
                          {isMobileDevice ? (
                            <PiDeviceMobile size={14} className="text-emerald-600 shrink-0" />
                          ) : (
                            <PiDesktop size={14} className="text-sky-600 shrink-0" />
                          )}
                          <span className="truncate max-w-[200px]" title={item.deviceInfo}>
                            {item.deviceInfo}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] font-mono text-text-muted mt-0.5">
                          <PiGlobe size={12} className="shrink-0" />
                          <span>{cleanIp(item.ipAddress)}</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4 whitespace-nowrap align-middle text-right">
                        {item.status === 'success' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                            <PiCheckCircle size={14} />
                            {t('statusSuccess')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                            <PiWarningCircle size={14} />
                            {t('statusFailed')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ─── Pagination Footer ─── */}
        <div className="px-4 py-3 bg-surface-input/40 border-t border-surface-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted shrink-0">
          <div>
            {t('showingRange', {
              from: logs.length > 0 ? (meta.page - 1) * meta.limit + 1 : 0,
              to: Math.min(meta.page * meta.limit, meta.total),
              total: meta.total,
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-card-hover disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              <PiCaretLeft size={14} />
            </button>
            <span className="px-3 py-1 rounded-lg bg-surface-card border border-surface-border font-semibold text-text-primary">
              {meta.page} / {meta.totalPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="p-2 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-card-hover disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              <PiCaretRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
