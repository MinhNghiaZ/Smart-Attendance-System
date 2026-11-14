"use client";

import { useState } from 'react';
import StatsGrid from './_components/StatsGrid';
import TodayScheduleTable from './_components/TodayScheduleTable';
import { useTranslations, useLocale } from 'next-intl';
import { useLecturerStats, useLecturerTodaySessions } from '@/lib/api/hooks/dashboard';
import { PiExport, PiSpinnerGap } from 'react-icons/pi';
import toast from 'react-hot-toast';

export default function LecturerDashboard() {
  const t = useTranslations('Lecturer');
  const language = useLocale();
  const { data: stats } = useLecturerStats();
  const { data: todayClasses } = useLecturerTodaySessions();
  const [isExporting, setIsExporting] = useState(false);

  const formattedDate = new Date().toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handleExportReport = async () => {
    try {
      setIsExporting(true);
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(
        language === 'vi' ? 'Tổng quan giảng dạy' : 'Teaching Overview'
      );

      sheet.mergeCells('A1:G1');
      const titleCell = sheet.getCell('A1');
      titleCell.value =
        language === 'vi'
          ? `BÁO CÁO TỔNG QUAN GIẢNG VIÊN (${formattedDate})`
          : `LECTURER OVERVIEW REPORT (${formattedDate})`;
      titleCell.font = { size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFD97706' },
      };
      titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
      sheet.getRow(1).height = 28;

      sheet.addRow([]);
      sheet.addRow([
        language === 'vi' ? 'Lớp phụ trách' : 'Assigned Classes',
        stats?.assignedClassesCount ?? 0,
        language === 'vi' ? 'Tổng sinh viên' : 'Total Students',
        stats?.totalStudentsCount ?? 0,
        language === 'vi' ? 'Chuyên cần TB' : 'Avg Attendance',
        `${stats?.averageAttendanceRate ?? 0}%`,
      ]);
      sheet.addRow([]);

      const headerRow = sheet.addRow(
        language === 'vi'
          ? ['Mã môn', 'Tên môn học', 'Phòng', 'Khung giờ', 'Hiện diện', 'Tỷ lệ (%)', 'Trạng thái']
          : ['Course Code', 'Course Name', 'Room', 'Time Range', 'Present / Total', 'Rate (%)', 'Status']
      );
      headerRow.font = { bold: true };

      for (const cls of todayClasses || []) {
        const localizedStatus =
          cls.status === 'ongoing'
            ? language === 'vi'
              ? 'Đang diễn ra'
              : 'Ongoing'
            : cls.status === 'completed'
              ? language === 'vi'
                ? 'Đã kết thúc'
                : 'Completed'
              : language === 'vi'
                ? 'Sắp diễn ra'
                : 'Upcoming';
        sheet.addRow([
          cls.courseCode,
          cls.courseName,
          `${cls.roomCode}${cls.building ? ` (${cls.building})` : ''}`,
          cls.timeRange,
          cls.attendanceRatio,
          `${cls.progressPercentage}%`,
          localizedStatus,
        ]);
      }

      sheet.columns = [
        { width: 14 },
        { width: 32 },
        { width: 18 },
        { width: 18 },
        { width: 16 },
        { width: 14 },
        { width: 16 },
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Bao_cao_giang_vien_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(
        language === 'vi' ? 'Đã xuất báo cáo Excel' : 'Excel report exported'
      );
    } catch {
      toast.error(
        language === 'vi' ? 'Không thể xuất báo cáo' : 'Failed to export report'
      );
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
            <h1 className="font-heading text-2xl font-bold text-text-primary tracking-tight">
              {t("lecturerDashboardTitle")}
            </h1>
            <span className="hidden xl:block text-xs text-text-secondary font-bold bg-surface-input px-2 py-1 rounded-md">
              {formattedDate}
            </span>
          </div>
          <p className="hidden xl:block text-text-muted text-xs mt-1 font-medium">
            {t("lecturerDashboardSubtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <StatsGrid stats={stats} />
          <button
            onClick={handleExportReport}
            disabled={isExporting}
            className="flex-shrink-0 text-white bg-amber-500 hover:bg-amber-600 px-3.5 py-2 rounded-xl text-sm font-bold trans-all active:scale-95 shadow-[0_0_15px_rgba(245,158,11,0.2)] hover:shadow-[0_0_20px_rgba(245,158,11,0.4)] h-[48px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isExporting ? (
              <PiSpinnerGap size={16} className="animate-spin" />
            ) : (
              <PiExport size={16} />
            )}
            {t("lecturerDashboardExport")}
          </button>
        </div>
      </div>

      {/* Today Schedule */}
      <div className="flex-1 min-h-0">
        <TodayScheduleTable classes={todayClasses || []} />
      </div>
    </div>
  );
}
