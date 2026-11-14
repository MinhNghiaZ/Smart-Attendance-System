"use client";
import { useState, use, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  PiArrowLeft,
  PiExport,
  PiFileXls,
  PiSpinnerGap,
  PiCalendarBlank,
  PiUsers,
  PiMapPin,
} from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';
import toast from 'react-hot-toast';

import SessionsList from './_components/SessionsList';
import AttendanceReport from './_components/AttendanceReport';
import AttendanceTable from './_components/AttendanceTable';
import SessionControlsPanel from './_components/SessionControlsPanel';
import ImportStudentsModal from '../../students/_components/ImportStudentsModal';

import { useClassDetails, useClassSessions } from '@/lib/api/hooks/classes';
import { useSessionAttendance, useBatchOverrideAttendance } from '@/lib/api/hooks/attendance';
import {
  formatAttendanceRecordForExport,
  isPendingFaceReviewRecord,
} from '@/components/attendance/attendanceBadges';

function formatScheduleTime(val?: string) {
  if (!val) return '--:--';
  if (val.includes('T')) return val.slice(11, 16);
  return val.slice(0, 5);
}

export default function LecturerClassDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations('Lecturer');
  const tClass = useTranslations('Admin.ClassDetails');
  const tTable = useTranslations('Admin.AttendanceTable');
  const locale = useLocale();
  const unwrappedParams = use(params);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const { data: classDetail, isLoading: isLoadingClass } = useClassDetails(unwrappedParams.id);
  const { data: sessionsData, isLoading: isLoadingSessions } = useClassSessions(unwrappedParams.id);

  // Sort sessions chronologically ascending (Buổi 1 = earliest date)
  const sortedSessions = useMemo(() => {
    const raw = sessionsData?.data || [];
    return [...raw].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [sessionsData?.data]);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (sortedSessions.length > 0) {
      setSelectedSessionId((prev) => {
        if (prev && sortedSessions.some((s) => s.sessionId === prev)) {
          return prev;
        }
        const vnMs = Date.now() + 7 * 60 * 60 * 1000;
        const todayStr = new Date(vnMs).toISOString().slice(0, 10);

        // 1. Session today or ongoing
        const todaySession = sortedSessions.find((s) => s.date === todayStr);
        if (todaySession) return todaySession.sessionId;

        const ongoingSession = sortedSessions.find((s) => s.sessionStatus === 'ongoing');
        if (ongoingSession) return ongoingSession.sessionId;

        // 2. Closest past session (date < todayStr, sorted descending)
        const pastSessions = sortedSessions
          .filter((s) => s.date < todayStr)
          .sort((a, b) => b.date.localeCompare(a.date));
        if (pastSessions.length > 0) return pastSessions[0].sessionId;

        // 3. Closest upcoming session (date > todayStr, sorted ascending)
        const upcomingSessions = sortedSessions
          .filter((s) => s.date > todayStr)
          .sort((a, b) => a.date.localeCompare(b.date));
        if (upcomingSessions.length > 0) return upcomingSessions[0].sessionId;

        return sortedSessions[0].sessionId;
      });
    }
  }, [sortedSessions]);

  const { data: attendanceData, isLoading: isLoadingAttendance } = useSessionAttendance(selectedSessionId);
  const batchOverride = useBatchOverrideAttendance();

  const [searchQuery, setSearchQuery] = useState('');

  // Keep active session summary in sync with live attendanceData
  const syncedSessions = useMemo(() => {
    return sortedSessions.map((s) => {
      if (s.sessionId === selectedSessionId && attendanceData?.summary) {
        return {
          ...s,
          summary: {
            ...s.summary,
            ...attendanceData.summary,
          },
        };
      }
      return s;
    });
  }, [sortedSessions, selectedSessionId, attendanceData?.summary]);

  const handleStatusChange = (studentId: string, status: 'present' | 'late' | 'absent' | 'excused') => {
    if (!selectedSessionId) return;
    batchOverride.mutate({
      sessionId: selectedSessionId,
      records: [{
        studentId,
        status,
        reason: 'Giảng viên cập nhật điểm danh thủ công tại lớp'
      }]
    });
  };

  const handleBatchStatusChange = (
    studentIds: string[],
    status: 'present' | 'late' | 'absent' | 'excused'
  ) => {
    if (!selectedSessionId || studentIds.length === 0) return;
    const toastId = toast.loading(
      locale === 'vi'
        ? `Đang cập nhật ${studentIds.length} sinh viên...`
        : `Updating ${studentIds.length} students...`
    );
    batchOverride.mutate(
      {
        sessionId: selectedSessionId,
        records: studentIds.map((studentId) => ({
          studentId,
          status,
          reason: 'Giảng viên cập nhật điểm danh hàng loạt tại lớp',
        })),
      },
      {
        onSuccess: (data) => {
          toast.success(
            locale === 'vi'
              ? `Đã cập nhật ${data.overridden} sinh viên thành công`
              : `Successfully updated ${data.overridden} students`,
            { id: toastId }
          );
        },
        onError: (err: any) => {
          toast.error(
            err?.response?.data?.message ||
              (locale === 'vi' ? 'Không thể cập nhật điểm danh' : 'Failed to update attendance'),
            { id: toastId }
          );
        },
      }
    );
  };

  const handleExport = async () => {
    if (!classDetail || !attendanceData) return;
    try {
      setIsExporting(true);
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(
        locale === 'vi' ? 'Bảng điểm danh' : 'Attendance Roster'
      );

      sheet.mergeCells('A1:I1');
      const titleCell = sheet.getCell('A1');
      titleCell.value =
        locale === 'vi'
          ? `DANH SÁCH ĐIỂM DANH — ${classDetail.subject.code} - ${classDetail.subject.name}`
          : `ATTENDANCE ROSTER — ${classDetail.subject.code} - ${classDetail.subject.name}`;
      titleCell.font = { size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFD97706' },
      };
      titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
      sheet.getRow(1).height = 28;

      const rate =
        attendanceData.summary.totalStudents > 0
          ? Math.round(
              ((attendanceData.summary.presentCount + attendanceData.summary.lateCount) /
                attendanceData.summary.totalStudents) *
                100
            )
          : 0;

      sheet.addRow([]);
      sheet.addRow([
        locale === 'vi' ? 'Ngày học:' : 'Session Date:',
        attendanceData.session.date,
        locale === 'vi' ? 'Phòng:' : 'Room:',
        attendanceData.session.room,
        locale === 'vi' ? 'Tỷ lệ có mặt:' : 'Attendance Rate:',
        `${rate}%`,
        locale === 'vi' ? 'Có mặt / Trễ / Vắng:' : 'Present / Late / Absent:',
        `${attendanceData.summary.presentCount} / ${attendanceData.summary.lateCount} / ${attendanceData.summary.absentCount}`,
      ]);
      sheet.addRow([]);

      const headerRow = sheet.addRow(
        locale === 'vi'
          ? [
              'STT',
              'MSSV',
              'Họ và tên',
              'Email',
              'Giờ điểm danh',
              'Phương thức',
              'Bước xác thực',
              'Chi tiết xác thực (Badges)',
              'Trạng thái',
            ]
          : [
              '#',
              'Student ID',
              'Full Name',
              'Email',
              'Check-in Time',
              'Method',
              'Verification Steps',
              'Verification Details (Badges)',
              'Status',
            ]
      );
      headerRow.font = { bold: true };

      attendanceData.students.forEach((stu, index) => {
        const exported = formatAttendanceRecordForExport(
          stu,
          attendanceData.session.validations,
          (key, values) => tTable(key as any, values as any),
        );
        const row = sheet.addRow([
          index + 1,
          stu.mssv,
          stu.name,
          stu.email,
          stu.checkedInAt
            ? new Date(stu.checkedInAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })
            : '—',
          exported.methodLabel,
          exported.stepsLabel,
          exported.badgesSummary,
          exported.statusLabel,
        ]);

        const statusCell = row.getCell(9);
        if (isPendingFaceReviewRecord(stu)) {
          statusCell.font = { bold: true, color: { argb: 'FFD97706' } };
        } else if (stu.status === 'present') {
          statusCell.font = { bold: true, color: { argb: 'FF059669' } };
        } else if (stu.status === 'late') {
          statusCell.font = { bold: true, color: { argb: 'FFD97706' } };
        } else if (stu.status === 'absent') {
          statusCell.font = { bold: true, color: { argb: 'FFDC2626' } };
        } else if (stu.status === 'excused') {
          statusCell.font = { bold: true, color: { argb: 'FF2563EB' } };
        }
      });

      sheet.columns = [
        { width: 8 },
        { width: 16 },
        { width: 28 },
        { width: 30 },
        { width: 16 },
        { width: 18 },
        { width: 16 },
        { width: 42 },
        { width: 22 },
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Diem_danh_${classDetail.subject.code}_${attendanceData.session.date}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(
        locale === 'vi' ? 'Đã xuất bảng điểm danh Excel' : 'Attendance Excel exported'
      );
    } catch {
      toast.error(
        locale === 'vi' ? 'Không thể xuất file Excel' : 'Failed to export Excel'
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoadingClass || isLoadingSessions) {
    return (
      <div className="flex justify-center py-20">
        <div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (!classDetail) {
    return <div className="text-center py-20 text-text-muted">{t('ClassDetailPage.notFound')}</div>;
  }

  const activeSession = attendanceData?.session;
  const schedules = classDetail.schedules || [];

  return (
    <div className="h-full max-w-[1600px] mx-auto w-full flex flex-col gap-2 overflow-hidden">
      {/* ── Row 1: Single-Line Compact Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <Link
            href="/lecturer/classes"
            className="p-1.5 rounded-xl bg-surface-card border border-surface-border hover:bg-surface-card-hover text-text-muted hover:text-amber-600 trans-color shrink-0"
          >
            <PiArrowLeft size={18} />
          </Link>

          <h1 className="text-lg sm:text-xl font-heading font-extrabold text-text-primary tracking-tight flex items-center gap-1.5">
            <span className="text-amber-600 dark:text-amber-400">{classDetail.subject.code}</span>
            <span className="text-text-muted font-normal">—</span>
            <span className="truncate">{classDetail.subject.name}</span>
          </h1>

          <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            {classDetail.semester.semesterName}
          </span>

          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-surface-card border border-surface-border text-text-secondary">
            <PiUsers size={13} className="text-amber-500" />
            <span>
              {classDetail.enrollmentCount || 0} {t('ClassesPage.students')}
            </span>
          </span>

          {schedules.map((sch) => {
            const dayLabel = tClass(`day_${sch.dayOfWeek}` as any) || sch.dayOfWeek;
            const timeLabel = `${formatScheduleTime(sch.startTime)}–${formatScheduleTime(sch.endTime)}`;
            return (
              <span
                key={sch.scheduleId}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
              >
                <PiCalendarBlank size={12} className="text-emerald-500 shrink-0" />
                <span>{dayLabel}</span>
                <span className="opacity-40">•</span>
                <span className="font-mono">{timeLabel}</span>
                <span className="opacity-40">•</span>
                <span className="inline-flex items-center gap-0.5 font-bold text-text-primary">
                  <PiMapPin size={11} className="text-amber-500" />
                  {sch.roomCode}
                </span>
              </span>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-card border border-surface-border rounded-xl text-xs font-semibold hover:bg-surface-card-hover text-text-primary trans-all hover:text-amber-600 hover:border-amber-500/30 cursor-pointer h-8"
          >
            <PiFileXls size={16} className="text-emerald-600 shrink-0" />
            <span>{t('ImportStudentsModal.title')}</span>
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting || !attendanceData}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-card border border-surface-border rounded-xl text-xs font-semibold hover:bg-surface-card-hover text-text-secondary trans-all hover:text-amber-600 hover:border-amber-500/30 cursor-pointer disabled:opacity-50 h-8"
          >
            {isExporting ? (
              <PiSpinnerGap size={16} className="animate-spin shrink-0" />
            ) : (
              <PiExport size={16} className="shrink-0" />
            )}
            <span>{t('lecturerDashboardExport')}</span>
          </button>
        </div>
      </div>

      {/* ── Row 2: Single-Line Session & Controls Toolbar ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <SessionsList
            sessions={syncedSessions}
            selectedSessionId={selectedSessionId}
            onSelectSession={setSelectedSessionId}
          />

          {attendanceData?.summary && (
            <AttendanceReport summary={attendanceData.summary} />
          )}
        </div>

        {activeSession && <SessionControlsPanel session={activeSession} />}
      </div>

      {/* ── Hero Element: Full-Width Attendance Table ── */}
      <div className="flex-1 flex flex-col min-h-0">
        {isLoadingAttendance ? (
          <div className="flex-1 flex justify-center items-center bg-surface-card rounded-2xl border border-surface-border">
            <div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full"></div>
          </div>
        ) : attendanceData ? (
          <AttendanceTable
            sessionId={selectedSessionId!}
            students={attendanceData.students}
            sessionValidations={activeSession?.validations}
            onStatusChange={handleStatusChange}
            onBatchStatusChange={handleBatchStatusChange}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            totalStudents={attendanceData.summary.totalStudents}
          />
        ) : (
          <div className="flex-1 bg-surface-card rounded-2xl border border-surface-border flex items-center justify-center text-text-muted font-medium">
            {t('ClassDetailPage.selectSession')}
          </div>
        )}
      </div>

      <ImportStudentsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        classes={[
          {
            sectionId: classDetail.sectionId,
            label: `${classDetail.subject.code} - ${classDetail.subject.name}`,
          },
        ]}
        defaultSectionId={classDetail.sectionId}
      />
    </div>
  );
}
