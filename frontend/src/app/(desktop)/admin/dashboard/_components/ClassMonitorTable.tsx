"use client";
import Link from 'next/link';
import { PiArrowRight, PiChalkboardTeacher } from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';
import clsx from 'clsx';
import type { ActiveClassItem } from '@/lib/api/hooks/dashboard';

interface Props {
  classes: ActiveClassItem[];
}

export default function ClassMonitorTable({ classes }: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();

  const getClassNameText = (name: string) => {
    if (language === 'en') return name;
    const dict: Record<string, string> = {
      'Web Programming': 'Lập trình Web',
      'Database Systems': 'Cơ sở Dữ liệu',
      'Computer Networks': 'Mạng Máy tính',
      'Artificial Intelligence': 'Trí tuệ Nhân tạo',
      'Introduction to Software Engineering': 'Nhập môn Kỹ thuật Phần mềm',
    };
    return dict[name] || name;
  };

  return (
    <div className="bg-surface-card rounded-3xl overflow-hidden trans-all animate-fade-in-up stagger-4 border border-surface-border shadow-sm">
      <div className="p-5 border-b border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-extrabold text-text-primary flex items-center gap-2.5">
            <PiChalkboardTeacher className="text-3xl text-accent" />
            {t("adminDashboardClassMonitor")}
          </h2>
          <p className="text-[15px] font-medium text-text-muted mt-1">{t("adminDashboardClassMonitorDesc")}</p>
        </div>
        <Link href="/admin/classes" className="text-sm font-semibold px-4 py-2 rounded-2xl trans-all hover:-translate-y-0.5 bg-accent/10 text-accent hover:bg-accent/20">
          {t("adminDashboardViewAll")}
        </Link>
      </div>

      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-[850px]">
          <thead>
            <tr className="bg-surface-input text-text-muted text-xs font-bold uppercase tracking-wider border-b border-surface-border">
              <th className="py-3 px-5">{t("classId") || "Class Code"}</th>
              <th className="py-3 px-5">{t("className")}</th>
              <th className="py-3 px-5">{t("classRoom")}</th>
              <th className="py-3 px-5">{t("classLecturer")}</th>
              <th className="py-3 px-5">{t("classSchedule")}</th>
              <th className="py-3 px-5 min-w-[160px]">{t("classSize")}</th>
              <th className="py-3 px-5 text-center">{t("classStatus")}</th>
              <th className="py-3 px-5 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls, idx) => (
              <tr key={idx} className="border-b border-surface-border last:border-0 row-hover group">
                <td className="py-3 px-5">
                  <span className="font-extrabold text-blue-600 dark:text-blue-400 font-heading text-[15px]">{cls.courseCode}</span>
                </td>
                <td className="py-3 px-5">
                  <p className="text-text-primary font-bold text-[15px]">{getClassNameText(cls.courseName)}</p>
                </td>
                <td className="py-3 px-5 text-text-secondary font-semibold text-[15px]">{cls.building} - {cls.roomCode}</td>
                <td className="py-3 px-5 text-text-muted font-medium text-[15px]">{cls.lecturerName}</td>
                <td className="py-3 px-5">
                  <div className="flex flex-col gap-1.5">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[13px] font-semibold bg-surface-input text-text-secondary w-fit">
                      {cls.scheduleTime}
                    </span>
                  </div>
                </td>
                <td className="py-3 px-5">
                  <div className="flex flex-col gap-2.5">
                    <div className="flex justify-between text-[13px]">
                      <span className="text-text-primary font-extrabold">{cls.attendanceRatio}</span>
                      <span className="text-text-muted font-bold">{Math.round(cls.progressPercentage)}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-surface-border rounded-full overflow-hidden shadow-inner">
                      <div className="h-full rounded-full"
                        style={{
                          width: '100%',
                          transform: `scaleX(${(cls.progressPercentage || 0) / 100})`,
                          transformOrigin: 'left',
                          background: cls.progressPercentage >= 80 ? 'linear-gradient(135deg, #10b981, #059669)' : cls.progressPercentage >= 50 ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #ef4444, #dc2626)',
                          transition: 'transform 1s cubic-bezier(0.4, 0, 0.2, 1)',
                        }}></div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-5 text-center">
                  <span className={clsx(
                    "inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold trans-all hover:-translate-y-0.5",
                    cls.status === 'ongoing'
                      ? "bg-emerald-600 text-white shadow-sm shadow-emerald-200/50"
                      : cls.status === 'completed'
                      ? "bg-gray-500 text-white shadow-sm shadow-gray-200/50"
                      : "bg-amber-500 text-white shadow-sm shadow-amber-200/50"
                  )}>
                    {cls.status === 'ongoing' && <span className="w-1.5 h-1.5 rounded-full bg-white/80 mr-1.5 animate-pulse"></span>}
                    {cls.status === 'ongoing' ? t("classOngoing") : cls.status === 'completed' ? (t("classCompleted") || 'Completed') : t("classUpcoming")}
                  </span>
                </td>
                <td className="py-3 px-5 text-right">
                  <Link href={`/admin/classes/${cls.sectionId}`} className="inline-flex text-text-muted hover:text-blue-600 trans-color p-2 rounded-xl hover:bg-surface-card-hover">
                    <PiArrowRight size={20} />
                  </Link>
                </td>
              </tr>
            ))}
            {classes.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-text-muted font-medium">
                  {t("noActiveClasses") || "No active classes right now."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
