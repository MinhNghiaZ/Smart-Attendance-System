"use client";
import { useState } from 'react';
import { PiCheckCircle, PiWarning, PiXCircle, PiX, PiCalendarBlank, PiCalendar, PiCalendarDots } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import type { ClassSession } from '../_types';
import type {
  AttendanceSummary,
  SessionInfo,
  StudentAttendanceRecord,
} from '@/lib/api/hooks/attendance';
import type { EnrolledStudentItem } from '@/lib/api/hooks/classes';
import {
  formatAttendanceRecordForExport,
  isPendingFaceReviewRecord,
} from '@/components/attendance/attendanceBadges';
import clsx from 'clsx';
import toast from 'react-hot-toast';

interface Props {
  sessions: ClassSession[];
  selectedSessionId?: string | null;
  summary?: AttendanceSummary;
  records?: StudentAttendanceRecord[];
  sessionValidations?: SessionInfo['validations'];
  enrolledStudents?: EnrolledStudentItem[];
  classInfo?: {
    code: string;
    name: string;
    semester: string;
    lecturer: string;
  };
}

type ExportRange = 'day' | 'week' | 'month' | 'semester';

interface ExportModalProps {
  type: 'excel' | 'pdf';
  onClose: () => void;
  onConfirm: (range: ExportRange) => void;
}

function ExportModal({ type, onClose, onConfirm }: ExportModalProps) {
  const [selected, setSelected] = useState<ExportRange>('semester');

  const t = useTranslations('Admin.AttendanceReport');

  const ranges: { id: ExportRange; label: string; icon: React.ElementType; desc: string }[] = [
    { id: 'day',      label: t('exportByDay'),      icon: PiCalendarBlank, desc: t('exportByDayDesc') },
    { id: 'week',     label: t('exportByWeek'),     icon: PiCalendarBlank, desc: t('exportByWeekDesc') },
    { id: 'month',    label: t('exportByMonth'),    icon: PiCalendar,      desc: t('exportByMonthDesc') },
    { id: 'semester', label: t('exportBySemester'), icon: PiCalendarDots, desc: t('exportBySemesterDesc') },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-surface-card rounded-2xl p-6 w-full max-w-[420px] shadow-2xl border border-surface-border trans-color"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-[17px] font-extrabold text-text-primary">
              {type === 'excel' ? t('exportExcel') : t('exportPdf')}
            </h3>
            <p className="text-[13px] text-text-muted mt-0.5">
              {t('selectDateRange')}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted hover:text-text-primary trans-color">
            <PiX size={20} />
          </button>
        </div>

        {/* Range options */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          {ranges.map(range => {
            const Icon = range.icon;
            const isActive = selected === range.id;
            return (
              <button
                key={range.id}
                onClick={() => setSelected(range.id)}
                className={clsx(
                  "relative flex flex-col items-start gap-2 p-4 rounded-xl border trans-all text-left",
                  isActive
                    ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10 shadow-sm shadow-emerald-100"
                    : "border-surface-border bg-surface-bg hover:border-emerald-300 hover:bg-surface-card-hover"
                )}
              >
                {range.id === 'semester' && (
                  <span className="absolute top-2 right-2 text-[9px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                    {t('suggested')}
                  </span>
                )}
                <div className={clsx(
                  "w-8 h-8 rounded-lg flex items-center justify-center",
                  isActive ? "bg-emerald-600 text-white" : "bg-surface-input text-text-secondary"
                )}>
                  <Icon size={18} />
                </div>
                <div>
                  <p className={clsx("text-[14px] font-bold", isActive ? "text-emerald-700 dark:text-emerald-400" : "text-text-primary")}>
                    {range.label}
                  </p>
                  <p className="text-[12px] text-text-muted mt-0.5 leading-snug">{range.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-surface-border text-text-secondary text-sm font-semibold hover:bg-surface-card-hover trans-all">
            {t('cancel')}
          </button>
          <button
            onClick={() => { onConfirm(selected); onClose(); }}
            className="flex-1 py-2.5 rounded-xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-md"
            style={{ background: type === 'excel' ? 'linear-gradient(135deg, #0d9488, #0f766e)' : 'linear-gradient(135deg, #6366f1, #4f46e5)' }}
          >
            {t('exportNow')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AttendanceReport({
  sessions,
  selectedSessionId,
  summary,
  records = [],
  sessionValidations,
  enrolledStudents = [],
  classInfo,
}: Props) {
  const t = useTranslations('Admin.AttendanceReport');
  const tTable = useTranslations('Admin.AttendanceTable');
  const tClass = useTranslations('Admin.ClassDetails');
  const [exportModal, setExportModal] = useState<'excel' | 'pdf' | null>(null);

  const selectedSession =
    sessions.find((s) => s.sessionId === selectedSessionId) || sessions[0];

  const totalPresent = summary
    ? summary.presentCount
    : selectedSession
    ? selectedSession.presentCount
    : sessions.reduce((sum, s) => sum + s.presentCount, 0);
  const totalLate = summary
    ? summary.lateCount
    : selectedSession
    ? selectedSession.lateCount
    : sessions.reduce((sum, s) => sum + s.lateCount, 0);
  const totalAbsent = summary
    ? summary.absentCount
    : selectedSession
    ? selectedSession.absentCount
    : sessions.reduce((sum, s) => sum + s.absentCount, 0);
  const totalStudents = summary
    ? summary.totalStudents
    : selectedSession
    ? selectedSession.totalStudents
    : totalPresent + totalLate + totalAbsent;

  const denominator = totalStudents > 0 ? totalStudents : totalPresent + totalLate + totalAbsent;

  const presentPercent = denominator > 0 ? Math.round((totalPresent / denominator) * 100) : 0;
  const latePercent = denominator > 0 ? Math.round((totalLate / denominator) * 100) : 0;
  const absentPercent = denominator > 0 ? Math.round((totalAbsent / denominator) * 100) : 0;

  const stats = [
    { label: t('present'), value: totalPresent, percent: presentPercent, color: '#10b981', icon: PiCheckCircle },
    { label: t('late'),    value: totalLate,    percent: latePercent,    color: '#f59e0b', icon: PiWarning },
    { label: t('absent'),  value: totalAbsent, percent: absentPercent,  color: '#ef4444', icon: PiXCircle },
  ];

  const filterSessionsByRange = (range: ExportRange): ClassSession[] => {
    if (!selectedSession) return sessions;
    if (range === 'day') return [selectedSession];
    const anchorDate = new Date(selectedSession.date);
    if (range === 'week') {
      const day = anchorDate.getDay() || 7;
      const startOfWeek = new Date(anchorDate);
      startOfWeek.setDate(anchorDate.getDate() - day + 1);
      startOfWeek.setHours(0, 0, 0, 0);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      endOfWeek.setHours(23, 59, 59, 999);
      return sessions.filter((s) => {
        const d = new Date(s.date);
        return d >= startOfWeek && d <= endOfWeek;
      });
    }
    if (range === 'month') {
      const monthPrefix = selectedSession.date.slice(0, 7);
      return sessions.filter((s) => s.date.startsWith(monthPrefix));
    }
    return sessions;
  };

  const handleConfirmExport = async (range: ExportRange) => {
    const mode = exportModal;
    if (!mode) return;

    const targetSessions = filterSessionsByRange(range);
    const courseCode = classInfo?.code || 'Class';
    const dateSuffix = selectedSession?.date || new Date().toISOString().slice(0, 10);

    if (mode === 'excel') {
      try {
        const ExcelJS = (await import('exceljs')).default;
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'EIU Smart Attendance System';
        workbook.created = new Date();

        // Sheet 1: Active Session Student Attendance
        const studentSheet = workbook.addWorksheet(
          t('sheetSession', { date: dateSuffix })
        );
        studentSheet.columns = [
          { header: '#', key: 'idx', width: 6 },
          { header: tTable('mssv'), key: 'mssv', width: 18 },
          { header: tTable('student'), key: 'name', width: 28 },
          { header: 'Email', key: 'email', width: 30 },
          { header: tTable('time'), key: 'time', width: 16 },
          { header: tTable('method'), key: 'method', width: 18 },
          { header: tTable('verificationSteps'), key: 'steps', width: 16 },
          { header: tTable('verificationDetails'), key: 'details', width: 42 },
          { header: tTable('attendance'), key: 'status', width: 22 },
        ];
        studentSheet.getRow(1).font = { bold: true };

        records.forEach((rec, idx) => {
          const exported = formatAttendanceRecordForExport(
            rec,
            sessionValidations,
            (key, values) => tTable(key as any, values as any),
          );
          const row = studentSheet.addRow({
            idx: idx + 1,
            mssv: rec.mssv,
            name: rec.name && rec.name !== 'Unknown' ? rec.name : rec.mssv,
            email: rec.email,
            time: rec.checkedInAt
              ? new Date(rec.checkedInAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: false,
                })
              : '—',
            method: exported.methodLabel,
            steps: exported.stepsLabel,
            details: exported.badgesSummary,
            status: exported.statusLabel,
          });

          const statusCell = row.getCell('status');
          if (isPendingFaceReviewRecord(rec)) {
            statusCell.font = { bold: true, color: { argb: 'FFD97706' } };
          } else if (rec.status === 'present') {
            statusCell.font = { bold: true, color: { argb: 'FF059669' } };
          } else if (rec.status === 'late') {
            statusCell.font = { bold: true, color: { argb: 'FFD97706' } };
          } else if (rec.status === 'absent') {
            statusCell.font = { bold: true, color: { argb: 'FFDC2626' } };
          } else if (rec.status === 'excused') {
            statusCell.font = { bold: true, color: { argb: 'FF2563EB' } };
          }
        });

        // Sheet 2: Sessions Summary for Range
        const sessionsSheet = workbook.addWorksheet(t('sheetSessionsSummary'));
        sessionsSheet.columns = [
          { header: '#', key: 'idx', width: 6 },
          { header: t('colDate'), key: 'date', width: 16 },
          { header: t('colDay'), key: 'day', width: 14 },
          { header: t('colTime'), key: 'time', width: 18 },
          { header: t('colRoom'), key: 'room', width: 14 },
          { header: t('present'), key: 'present', width: 12 },
          { header: t('late'), key: 'late', width: 12 },
          { header: t('absent'), key: 'absent', width: 12 },
          { header: t('colTotal'), key: 'total', width: 12 },
        ];
        sessionsSheet.getRow(1).font = { bold: true };

        targetSessions.forEach((s, idx) => {
          sessionsSheet.addRow({
            idx: idx + 1,
            date: s.date,
            day: tClass(`day_${s.dayOfWeek}` as any) || s.dayOfWeek,
            time: `${s.startTime?.slice(0, 5) || ''} - ${s.endTime?.slice(0, 5) || ''}`,
            room: s.room || '—',
            present: s.presentCount,
            late: s.lateCount,
            absent: s.absentCount,
            total: s.totalStudents,
          });
        });

        // Sheet 3: Semester Student Stats (if enrolledStudents provided)
        if (enrolledStudents.length > 0 && range !== 'day') {
          const statsSheet = workbook.addWorksheet(t('sheetSemesterStats'));
          statsSheet.columns = [
            { header: '#', key: 'idx', width: 6 },
            { header: tTable('mssv'), key: 'mssv', width: 18 },
            { header: tTable('student'), key: 'name', width: 28 },
            { header: 'Email', key: 'email', width: 30 },
            { header: t('present'), key: 'present', width: 12 },
            { header: t('late'), key: 'late', width: 12 },
            { header: t('absent'), key: 'absent', width: 12 },
            { header: '%', key: 'rate', width: 12 },
          ];
          statsSheet.getRow(1).font = { bold: true };

          enrolledStudents.forEach((stu, idx) => {
            statsSheet.addRow({
              idx: idx + 1,
              mssv: stu.mssv || stu.username || '',
              name: stu.fullName || stu.name || '',
              email: stu.email,
              present: stu.attendanceStats?.presentCount ?? 0,
              late: stu.attendanceStats?.lateCount ?? 0,
              absent: stu.attendanceStats?.absentCount ?? 0,
              rate: `${stu.attendanceStats?.attendanceRate ?? stu.attendanceRate ?? 0}%`,
            });
          });
        }

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `EIU_${courseCode}_${range}_${dateSuffix}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      } catch (err: any) {
        toast.error(err?.message || t('exportFailed'));
      }
      return;
    }

    // PDF Export via formatted printable report window
    const printWin = window.open('', '_blank', 'width=960,height=720');
    if (!printWin) return;

    const studentRowsHtml = records
      .map((rec, idx) => {
        const exported = formatAttendanceRecordForExport(
          rec,
          sessionValidations,
          (key, values) => tTable(key as any, values as any),
        );
        const methodWithSteps =
          exported.stepsLabel !== '—'
            ? `${exported.methodLabel} (${exported.stepsLabel})`
            : exported.methodLabel;
        return `
        <tr>
          <td style="text-align:center">${idx + 1}</td>
          <td>${rec.mssv}</td>
          <td>${rec.name && rec.name !== 'Unknown' ? rec.name : rec.mssv}</td>
          <td>${rec.email}</td>
          <td>${
            rec.checkedInAt
              ? new Date(rec.checkedInAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: false,
                })
              : '—'
          }</td>
          <td>${methodWithSteps}</td>
          <td>${exported.badgesSummary}</td>
          <td><b>${exported.statusLabel}</b></td>
        </tr>`;
      })
      .join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>EIU Attendance Report - ${courseCode} (${dateSuffix})</title>
          <style>
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 24px; color: #1e293b; }
            h1 { font-size: 20px; margin-bottom: 4px; }
            p.meta { font-size: 13px; color: #475569; margin: 2px 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
            th { background: #f1f5f9; font-weight: bold; }
          </style>
        </head>
        <body>
          <h1>${classInfo?.code || ''} — ${classInfo?.name || ''}</h1>
          <p class="meta">${classInfo?.semester || ''} | ${classInfo?.lecturer || ''}</p>
          <p class="meta">${selectedSession?.date || ''} (${selectedSession?.startTime?.slice(0, 5) || ''} – ${selectedSession?.endTime?.slice(0, 5) || ''}) • ${t('present')}: ${totalPresent} | ${t('late')}: ${totalLate} | ${t('absent')}: ${totalAbsent}</p>
          <table>
            <thead>
              <tr>
                <th style="width:40px;text-align:center">#</th>
                <th>${tTable('mssv')}</th>
                <th>${tTable('student')}</th>
                <th>Email</th>
                <th>${tTable('time')}</th>
                <th>${tTable('method')}</th>
                <th>${tTable('verificationDetails')}</th>
                <th>${tTable('attendance')}</th>
              </tr>
            </thead>
            <tbody>${studentRowsHtml}</tbody>
          </table>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <>
      <div className="bg-surface-card rounded-xl border border-surface-border trans-color px-4 py-2 shrink-0 h-full flex items-center">
        <div className="flex items-center gap-4 w-full">
          {/* Stats section - inline */}
          <div className="flex items-center gap-4 flex-1 min-w-0">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="flex items-center gap-1.5">
                  <Icon size={16} style={{ color: stat.color }} className="shrink-0" />
                  <span className="text-[12px] font-semibold text-text-muted">{stat.label}</span>
                  <span className="text-[15px] font-heading font-extrabold text-text-primary leading-none">{stat.value}</span>
                  <span className="text-[11px] font-extrabold leading-none" style={{ color: stat.color }}>{stat.percent}%</span>
                </div>
              );
            })}
          </div>

          {/* Divider */}
          <div className="w-px h-5 bg-surface-border shrink-0" />

          {/* Export buttons - compact */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setExportModal('excel')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white trans-all hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}>
              {t('excel')}
            </button>
            <button
              onClick={() => setExportModal('pdf')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-surface-border text-text-secondary bg-surface-bg hover:bg-surface-card-hover trans-all hover:-translate-y-0.5 whitespace-nowrap cursor-pointer">
              {t('pdf')}
            </button>
          </div>
        </div>
      </div>

      {/* Export Range Modal */}
      {exportModal && (
        <ExportModal
          type={exportModal}
          onClose={() => setExportModal(null)}
          onConfirm={handleConfirmExport}
        />
      )}
    </>
  );
}
