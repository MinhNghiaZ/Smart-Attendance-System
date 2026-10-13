"use client";
import { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  PiMagnifyingGlass,
  PiFunnel,
  PiUsers,
  PiCalendarBlank,
  PiMapPin,
  PiChalkboardTeacher,
} from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';
import { useClasses } from '@/lib/api/hooks/classes';
import { useSemesters } from '@/lib/api/hooks/academic';

export default function LecturerClassesPage() {
  const t = useTranslations('Lecturer');
  const locale = useLocale();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('all');

  const { data: semestersData } = useSemesters();
  const semesters = semestersData?.data || [];
  const { data: classesData, isLoading } = useClasses(1, 100);
  const classes = classesData?.data || [];

  const semesterOptions = useMemo(() => {
    if (semesters.length > 0) return semesters;
    const map = new Map<string, { semesterId: string; semesterName: string }>();
    for (const c of classes) {
      if (c.semester?.semesterId) {
        map.set(c.semester.semesterId, {
          semesterId: c.semester.semesterId,
          semesterName: c.semester.semesterName,
        });
      }
    }
    return Array.from(map.values());
  }, [semesters, classes]);

  const filteredClasses = classes.filter((cls) => {
    if (selectedSemesterId !== 'all' && cls.semester.semesterId !== selectedSemesterId) {
      return false;
    }
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      cls.subject.code.toLowerCase().includes(q) ||
      cls.subject.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto w-full">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-heading font-extrabold text-text-primary tracking-tight">
            {t('lecturerClassesTitle')}
          </h1>
          <p className="text-text-muted mt-1 font-medium">{t('lecturerClassesSubtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <PiMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
            <input
              type="text"
              placeholder={t('ClassesPage.searchClasses')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-surface-border rounded-xl text-sm focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 trans-all shadow-sm"
            />
          </div>
          <div className="relative flex items-center">
            <PiFunnel className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" size={16} />
            <select
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="pl-9 pr-8 py-2.5 bg-surface-card border border-surface-border rounded-xl text-sm font-semibold text-text-primary hover:bg-surface-card-hover focus:outline-none focus:border-amber-500 trans-all shadow-sm cursor-pointer"
            >
              <option value="all">
                {locale === 'vi' ? 'Tất cả học kỳ' : 'All Semesters'}
              </option>
              {semesterOptions.map((sem) => (
                <option key={sem.semesterId} value={sem.semesterId}>
                  {sem.semesterName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredClasses.map((cls, idx) => (
            <Link
              href={`/lecturer/classes/${cls.sectionId}`}
              key={cls.sectionId}
              className="bg-surface-card rounded-2xl p-5 border border-surface-border shadow-sm trans-all hover:-translate-y-1 hover:shadow-md hover:border-amber-500/30 group flex flex-col"
              style={{ animationDelay: `${idx * 50}ms` }}
            >
              <div className="flex justify-between items-start mb-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center border border-amber-100 dark:border-amber-500/20 group-hover:scale-110 trans-all duration-300">
                  <PiChalkboardTeacher size={24} className="text-amber-600 dark:text-amber-500" />
                </div>
                <span className="px-2.5 py-1 text-xs font-bold rounded-lg bg-surface-input text-text-secondary border border-surface-border">
                  {cls.semester.semesterName}
                </span>
              </div>
              <div className="flex-1">
                <h3 className="font-heading text-lg font-bold text-text-primary group-hover:text-amber-600 trans-color line-clamp-2 leading-tight mb-1.5">
                  {cls.subject.name}
                </h3>
                <p className="text-sm font-bold text-text-muted mb-4">{cls.subject.code}</p>
              </div>
              <div className="pt-4 border-t border-surface-border/50 flex items-center justify-between mt-auto gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-text-secondary">
                  {cls.roomCode && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-input border border-surface-border text-text-secondary">
                      <PiMapPin size={13} className="text-amber-500" />
                      {cls.roomCode}
                    </span>
                  )}
                  {typeof cls.totalSessions === 'number' && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-input border border-surface-border text-text-secondary">
                      <PiCalendarBlank size={13} className="text-text-muted" />
                      {cls.completedSessions ?? 0}/{cls.totalSessions}
                    </span>
                  )}
                </div>
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 shrink-0">
                  <PiUsers size={14} />
                  {cls.enrollmentCount ?? 0} {t('ClassesPage.students')}
                </span>
              </div>
            </Link>
          ))}
          {filteredClasses.length === 0 && (
            <div className="col-span-full py-16 text-center text-text-muted bg-surface-card rounded-2xl border border-surface-border">
              <PiChalkboardTeacher size={48} className="mx-auto mb-3 opacity-20" />
              <p className="font-medium text-lg">{t('ClassesPage.noClassesFound')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
