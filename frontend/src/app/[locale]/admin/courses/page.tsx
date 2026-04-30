'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { adminService } from '../services/adminService';
import type { Course } from '@/types/models';
import Card from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { Link } from '@/i18n/routing';
import { HiOutlinePlus, HiOutlineBookOpen, HiOutlineUser, HiOutlineCalendar, HiOutlineLocationMarker } from 'react-icons/hi';

type CourseWithStats = Course & { teacherName: string; studentCount: number };

export default function AdminCoursesPage() {
  const tCourses = useTranslations('courses');
  const tCommon = useTranslations('common');
  const tAttendance = useTranslations('attendance');
  const [courses, setCourses] = useState<CourseWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getAllCourses().then(data => {
      setCourses(data);
      setLoading(false);
    });
  }, []);

  return (
    <div className="p-2 pt-6">
      <Card className="mb-5 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-navy-700 dark:text-white">
              {tCourses('title')}
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {tCourses('subtitle', { count: courses.length })}
            </p>
          </div>
          <button className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-brand-600 hover:shadow-md active:scale-[0.98]">
            <HiOutlinePlus className="h-4 w-4" /> {tCourses('addCourse')}
          </button>
        </div>
      </Card>

      <Card className="p-4">
        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-navy-700">
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCourses('courseId')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCourses('name')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCourses('teacher')}</th>
                  <th className="px-4 py-3 text-center text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCourses('students')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCourses('schedule')}</th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCommon('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((course) => (
                  <tr key={course.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/40">
                    <td className="px-4 py-4">
                      <span className="rounded bg-brand-50 px-2 py-1 font-mono text-xs font-bold text-brand-600 dark:bg-navy-900 dark:text-brand-400">
                        {course.courseCode}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-medium text-navy-700 dark:text-white">{course.name}</div>
                      <div className="flex items-center gap-1 text-[10px] text-gray-500">
                        <Badge variant="info" className="text-[9px] py-0 px-1">{course.credits} TC</Badge>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-100 dark:bg-navy-900">
                          <HiOutlineUser className="h-4 w-4" />
                        </div>
                        <span className="text-sm">{course.teacherName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center font-bold text-navy-700 dark:text-white">
                      {course.studentCount}
                    </td>
                    <td className="px-4 py-4">
                      <div className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
                        <div className="flex items-center gap-1">
                          <HiOutlineCalendar className="h-3.5 w-3.5" /> {course.schedule}
                        </div>
                        <div className="flex items-center gap-1">
                          <HiOutlineLocationMarker className="h-3.5 w-3.5" /> {course.room}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <Link
                        href={`/admin/courses/${course.id}`}
                        className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-brand-500 transition-all hover:bg-brand-50 dark:border-navy-600 dark:text-brand-400 dark:hover:bg-navy-900"
                      >
                        {tCommon('viewDetails')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
