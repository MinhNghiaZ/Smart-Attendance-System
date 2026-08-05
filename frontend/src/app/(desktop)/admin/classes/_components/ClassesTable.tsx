"use client";
import Link from 'next/link';
import { PiArrowRight } from 'react-icons/pi';
import type { ClassListItem } from '../_types';
import { useTranslations, useLocale } from 'next-intl';
import clsx from 'clsx';

interface Props {
  classes: ClassListItem[];
}

export default function ClassesTable({ classes }: Props) {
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

  const getScheduleText = (schedule: string) => {
    if (language === 'vi') return schedule;
    return schedule
      .replace(/Thứ 2/g, 'Mon')
      .replace(/Thứ 3/g, 'Tue')
      .replace(/Thứ 4/g, 'Wed')
      .replace(/Thứ 5/g, 'Thu')
      .replace(/Thứ 6/g, 'Fri')
      .replace(/Thứ 7/g, 'Sat')
      .replace(/Chủ Nhật/g, 'Sun');
  };

  const getStatusText = (status: string) => {
    if (status === 'ongoing') return t("classOngoing");
    if (status === 'upcoming') return t("classUpcoming");
    return language === 'vi' ? 'Đã kết thúc' : 'Finished';
  };

  return (
    <div className="bg-surface-card rounded-2xl overflow-hidden border border-surface-border shadow-sm animate-fade-in-up stagger-1 flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full text-left border-collapse min-w-[850px] relative">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t("classId")}</th>
              <th className="py-4 px-6 font-semibold">{t("className")}</th>
              <th className="py-4 px-6 font-semibold">{t("classRoom")}</th>
              <th className="py-4 px-6 font-semibold">{t("classLecturer")}</th>
              <th className="py-4 px-6 font-semibold">{t("classSchedule")}</th>
              <th className="py-4 px-6 font-semibold min-w-[160px]">{t("classSize")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("classStatus")}</th>
              <th className="py-4 px-6 font-semibold text-right"></th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls, idx) => (
              <tr key={idx} className="border-b border-surface-border/50 last:border-0 row-hover group">
                <td className="py-5 px-6">
                  <span className="font-bold text-accent dark:text-emerald-400 font-heading text-base">{cls.id}</span>
                </td>
                <td className="py-5 px-6">
                  <p className="text-text-primary font-semibold text-sm">{getClassNameText(cls.name)}</p>
                </td>
                <td className="py-5 px-6 text-text-secondary font-medium text-sm">{cls.room}</td>
                <td className="py-5 px-6 text-text-secondary text-sm">{cls.lecturer}</td>
                <td className="py-5 px-6">
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold text-text-primary">{getScheduleText(cls.schedule)}</span>
                    <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-medium bg-surface-input text-text-secondary w-fit">
                      {cls.time}
                    </span>
                  </div>
                </td>
                <td className="py-5 px-6">
                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-text-primary font-bold">{cls.attendance}</span>
                      <span className="text-text-muted">{cls.progress}%</span>
                    </div>
                    <div className="w-full h-2 bg-surface-input rounded-full overflow-hidden">
                      <div className="h-full rounded-full trans-all"
                        style={{
                          width: `${cls.progress}%`,
                          background: cls.progress >= 80 ? 'linear-gradient(135deg, #10b981, #059669)' : cls.progress >= 50 ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #ef4444, #dc2626)',
                        }}></div>
                    </div>
                  </div>
                </td>
                <td className="py-5 px-6 text-center">
                  <span className={clsx(
                    "inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap trans-all hover:-translate-y-0.5",
                    cls.status === 'ongoing'
                      ? "bg-emerald-600 text-white shadow-sm shadow-emerald-200/50"
                      : cls.status === 'upcoming'
                        ? "bg-amber-500 text-white shadow-sm shadow-amber-200/50"
                        : "bg-slate-500 text-white shadow-sm shadow-slate-200/50"
                  )}>
                    {cls.status === 'ongoing' && <span className="w-1.5 h-1.5 rounded-full bg-white/80 mr-1.5 animate-pulse"></span>}
                    {getStatusText(cls.status)}
                  </span>
                </td>
                <td className="py-5 px-6 text-right">
                  <Link href={`/admin/classes/${cls.id}`} className="inline-flex text-text-muted hover:text-accent trans-color p-2 rounded-xl hover:bg-accent/5">
                    <PiArrowRight size={18} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
