'use client';

import { useEffect, useState } from 'react';
import { adminService } from '../services/adminService';
import type { Course } from '@/types/models';
import Card from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { Link } from '@/i18n/routing';

type CourseWithStats = Course & { teacherName: string; studentCount: number };

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<CourseWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getAllCourses().then(data => {
      setCourses(data);
      setLoading(false);
    });
  }, []);

  return (
    <div className="p-4">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-700 dark:text-white">
            Quản lý Lớp Học Phần
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Danh sách tất cả các môn học đang được tổ chức giảng dạy.
          </p>
        </div>
        <button className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-brand-600">
          + Thêm lớp học
        </button>
      </div>

      <Card className="w-full p-6">
        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600 dark:text-gray-400">
              <thead className="bg-gray-50 text-xs uppercase text-gray-700 dark:bg-navy-800 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3">Mã MH</th>
                  <th className="px-4 py-3">Tên môn học</th>
                  <th className="px-4 py-3">Giảng viên</th>
                  <th className="px-4 py-3 text-center">Tín chỉ</th>
                  <th className="px-4 py-3 text-center">Sĩ số</th>
                  <th className="px-4 py-3">Lịch học</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((course) => (
                  <tr
                    key={course.id}
                    className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/50"
                  >
                    <td className="px-4 py-4 font-bold text-navy-700 dark:text-white">
                      {course.courseCode}
                    </td>
                    <td className="px-4 py-4 font-medium text-navy-700 dark:text-white">
                      {course.name}
                    </td>
                    <td className="px-4 py-4">{course.teacherName}</td>
                    <td className="px-4 py-4 text-center">
                      <Badge variant="info">{course.credits} TC</Badge>
                    </td>
                    <td className="px-4 py-4 text-center font-medium">
                      {course.studentCount}
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-xs">
                        <p>{course.schedule}</p>
                        <p className="text-gray-500">{course.room}</p>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <Link
                        href={`/admin/courses/${course.id}`}
                        className="font-medium text-brand-500 hover:underline dark:text-brand-400"
                      >
                        Chi tiết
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
