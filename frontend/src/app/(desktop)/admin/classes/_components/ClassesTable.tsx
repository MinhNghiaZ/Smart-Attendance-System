"use client";
import Link from 'next/link';
import { PiArrowRight } from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';
import clsx from 'clsx';
import type { ClassSectionResponse } from '@/lib/api/hooks/classes';

interface Props {
  classes: ClassSectionResponse[];
  isLoading?: boolean;
}

export default function ClassesTable({ classes, isLoading }: Props) {
  const t = useTranslations('Admin');
  const language = useLocale();

  const getClassNameText = (name: string) => {
    if (language === 'en') return name;
    return name;
  };

  if (isLoading) {
    return (
      <div className="bg-surface-card rounded-2xl p-8 border border-surface-border shadow-sm flex items-center justify-center">
        <span className="text-text-muted font-medium">Đang tải dữ liệu...</span>
      </div>
    );
  }

  return (
    <div className="bg-surface-card rounded-2xl overflow-hidden border border-surface-border shadow-sm animate-fade-in-up stagger-1 flex-1 flex flex-col min-h-0">
      <div className="overflow-auto custom-scrollbar flex-1">
        <table className="w-full text-left border-collapse min-w-[850px] relative">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t("classId") || "Mã HP"}</th>
              <th className="py-4 px-6 font-semibold">{t("className") || "Môn học"}</th>
              <th className="py-4 px-6 font-semibold">{t("classLecturer") || "Giảng viên"}</th>
              <th className="py-4 px-6 font-semibold">{t("classSemester") || "Học kỳ"}</th>
              <th className="py-4 px-6 font-semibold">{t("classSessions") || "Số tiết"}</th>
              <th className="py-4 px-6 font-semibold text-right">Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((cls, idx) => (
              <tr key={idx} className="border-b border-surface-border/50 last:border-0 row-hover group">
                <td className="py-5 px-6">
                  <span className="font-bold text-accent dark:text-emerald-400 font-heading text-base">{cls.subject?.code || cls.sectionId.split('-')[0]}</span>
                </td>
                <td className="py-5 px-6">
                  <p className="text-text-primary font-semibold text-sm">{getClassNameText(cls.subject?.name || "N/A")}</p>
                </td>
                <td className="py-5 px-6 text-text-secondary text-sm">{cls.lecturer?.fullName || "N/A"}</td>
                <td className="py-5 px-6 text-text-secondary text-sm">{cls.semester?.semesterName || "N/A"}</td>
                <td className="py-5 px-6 text-text-secondary text-sm">
                  {cls.totalSessions !== undefined 
                    ? <span className="font-medium text-text-primary">{cls.completedSessions} / {cls.totalSessions}</span>
                    : "N/A"}
                </td>
                <td className="py-5 px-6 text-right">
                  <Link href={`/admin/classes/${cls.sectionId}`} className="inline-flex text-text-muted hover:text-accent trans-color p-2 rounded-xl hover:bg-accent/5">
                    <PiArrowRight size={18} />
                  </Link>
                </td>
              </tr>
            ))}
            {classes.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-text-muted">Không có lớp học nào.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
