"use client";

import { useState } from 'react';
import StatsGrid from './_components/StatsGrid';
import ClassMonitorTable from './_components/ClassMonitorTable';
import { useTranslations, useLocale } from 'next-intl';
import { useAdminStats, useAdminActiveClasses } from '@/lib/api/hooks/dashboard';
import toast from 'react-hot-toast';

export default function AdminDashboard() {
  const t = useTranslations('Admin');
  const tExport = useTranslations('Admin.DashboardExport');
  const language = useLocale();
  const { data: stats } = useAdminStats();
  const { data: activeClasses } = useAdminActiveClasses();
  const [isExporting, setIsExporting] = useState(false);

  const formattedDate = new Date().toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handleExportDashboard = async () => {
    setIsExporting(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'EIU Smart Attendance System';
      workbook.created = new Date();

      // Sheet 1: Overview
      const summarySheet = workbook.addWorksheet(tExport('sheetOverview'));
      summarySheet.columns = [
        { header: tExport('colMetric'), key: 'metric', width: 35 },
        { header: tExport('colValue'), key: 'value', width: 25 },
      ];
      summarySheet.getRow(1).font = { bold: true };
      summarySheet.addRows([
        { metric: t('totalClasses'), value: stats?.totalClasses ?? 0 },
        { metric: t('students'), value: stats?.totalStudents ?? 0 },
        { metric: t('attendanceRate'), value: `${stats?.overallAttendanceRate ?? 0}%` },
        { metric: t('ongoingSessions'), value: stats?.activeClassesNow ?? 0 },
      ]);

      // Sheet 2: Class Monitor Today
      const classesSheet = workbook.addWorksheet(tExport('sheetTodayClasses'));
      classesSheet.columns = [
        { header: '#', key: 'idx', width: 6 },
        { header: t('classId'), key: 'code', width: 16 },
        { header: t('className'), key: 'name', width: 32 },
        { header: t('classRoom'), key: 'room', width: 18 },
        { header: t('classLecturer'), key: 'lecturer', width: 26 },
        { header: t('classSchedule'), key: 'schedule', width: 20 },
        { header: t('classSize'), key: 'ratio', width: 16 },
        { header: '%', key: 'percent', width: 12 },
        { header: t('classStatus'), key: 'status', width: 18 },
      ];
      classesSheet.getRow(1).font = { bold: true };

      (activeClasses || []).forEach((cls, idx) => {
        classesSheet.addRow({
          idx: idx + 1,
          code: cls.courseCode,
          name: cls.courseName,
          room: `${cls.building} - ${cls.roomCode}`,
          lecturer: cls.lecturerName,
          schedule: cls.scheduleTime,
          ratio: cls.attendanceRatio,
          percent: `${Math.round(cls.progressPercentage || 0)}%`,
          status:
            cls.status === 'ongoing'
              ? t('classOngoing')
              : cls.status === 'completed'
              ? t('classCompleted')
              : t('classUpcoming'),
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const todayIso = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `EIU_Admin_Dashboard_${todayIso}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err?.message || tExport('exportFailed'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex flex-col h-full space-y-5">
      {/* Page Header & Stats inline */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 animate-fade-in-up">
        <div className="flex-shrink-0">
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl font-bold text-text-primary tracking-tight">{t("adminDashboardTitle")}</h1>
            <span className="hidden xl:block text-xs text-text-secondary font-bold bg-surface-input px-2 py-1 rounded-md">{formattedDate}</span>
          </div>
          <p className="hidden xl:block text-text-muted text-xs mt-1 font-medium">{t("adminDashboardSubtitle")}</p>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <StatsGrid stats={stats} />
          <button
            onClick={handleExportDashboard}
            disabled={isExporting}
            className="flex-shrink-0 text-white bg-accent hover:bg-accent-dark px-3 py-2 rounded-xl text-sm font-bold trans-all active:scale-95 shadow-sm box-glow h-[48px] flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            {t("adminDashboardExport")}
          </button>
        </div>
      </div>

      {/* Class Monitor Table */}
      <div className="flex-1 min-h-0">
        <ClassMonitorTable classes={activeClasses || []} />
      </div>
    </div>
  );
}
