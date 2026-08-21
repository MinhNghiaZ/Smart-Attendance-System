"use client";

import { PiWarningCircleFill } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import type { AtRiskCourse } from '@/lib/api/hooks/dashboard';

export default function AtRiskCourses({ courses }: { courses: AtRiskCourse[] }) {
  const t = useTranslations('Student');

  if (!courses || courses.length === 0) return null;

  return (
    <div className="px-5 mt-5">
      <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <PiWarningCircleFill size={20} className="animate-pulse" />
          <h3 className="font-bold text-sm uppercase tracking-wide">{t('atRiskCourses') || 'At Risk Courses'}</h3>
        </div>
        <div className="flex flex-col gap-2.5">
          {courses.map((course) => (
            <div key={course.sectionId} className="bg-white dark:bg-surface-card p-3 rounded-xl border border-red-100 dark:border-red-500/10 shadow-sm">
              <div className="flex justify-between items-start mb-1">
                <span className="font-bold text-text-primary text-[14px] leading-tight flex-1 pr-2">{course.subjectName}</span>
                <span className="font-black text-red-600 dark:text-red-400 text-[14px]">{course.absentRate}%</span>
              </div>
              <p className="text-[12px] font-medium text-text-secondary">{course.subjectCode}</p>
              <p className="text-[12px] font-semibold text-red-500 mt-1.5">
                {t('atRiskWarning', { rate: course.absentRate, threshold: 20 })}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
