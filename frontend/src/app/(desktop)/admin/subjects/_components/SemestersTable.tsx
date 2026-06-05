"use client";
import { PiPencil, PiTrash } from 'react-icons/pi';
import type { Semester } from '../_types';
import { useLanguage } from '@/context/LanguageContext';

interface Props {
  semesters: Semester[];
}

export default function SemestersTable({ semesters }: Props) {
  const { t, language } = useLanguage();

  const getSemesterName = (name: string) => {
    if (language === 'vi') return name;
    return name.replace('Học kỳ', 'Semester');
  };

  return (
    <div className="bg-surface-card rounded-[20px] overflow-hidden border border-surface-border/50">
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-[600px]">
          <thead>
            <tr className="bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <th className="py-4 px-6 font-semibold">{t("semesters")}</th>
              <th className="py-4 px-6 font-semibold">{t("startDate")}</th>
              <th className="py-4 px-6 font-semibold">{t("endDate")}</th>
              <th className="py-4 px-6 font-semibold text-center">{t("status")}</th>
              <th className="py-4 px-6 font-semibold text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {semesters.map((sem) => (
              <tr key={sem.id} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-color">
                <td className="py-4 px-6">
                  <span className="text-text-primary font-semibold text-sm">{getSemesterName(sem.name)}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-secondary text-sm">{sem.startDate}</span>
                </td>
                <td className="py-4 px-6">
                  <span className="text-text-secondary text-sm">{sem.endDate}</span>
                </td>
                <td className="py-4 px-6 text-center">
                  {sem.isActive ? (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-green-500/10 text-green-500 border border-green-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5 animate-pulse"></span>
                      {t("activeStatus")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-surface-input text-text-muted border border-surface-border">
                      {t("finishedStatus")}
                    </span>
                  )}
                </td>
                <td className="py-4 px-6 text-right">
                  <div className="flex justify-end gap-2">
                    <button className="p-2 text-text-muted hover:text-blue-500 hover:bg-blue-500/10 rounded-xl trans-all">
                      <PiPencil size={16} />
                    </button>
                    <button className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl trans-all">
                      <PiTrash size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
