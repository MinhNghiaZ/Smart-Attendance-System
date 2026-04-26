'use client';

import { useTranslations } from 'next-intl';
import {
  HiOutlineUserGroup,
  HiOutlineClipboardCheck,
  HiOutlineExclamationCircle,
  HiOutlineBookOpen,
  HiOutlineAcademicCap,
  HiOutlineTrendingUp,
} from 'react-icons/hi';
import Widget from '../components/common/Widget';
import Card from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { useEffect, useState } from 'react';
import { adminService } from '../services/adminService';
import { formatPercent } from '@/utils/format';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { useTheme } from '@/contexts/ThemeContext';

const CHART_COLORS = ['#7C3AED', '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

export default function AdminAnalytics() {
  const t = useTranslations('dashboard');
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [stats, setStats] = useState({
    totalStudents: 0,
    totalTeachers: 0,
    totalCourses: 0,
    todayAttendance: 0,
    absentToday: 0,
    attendanceRate: 0,
    mockDailyAttendance: [] as any[],
    mockCourseDistribution: [] as any[],
  });
  const [recentRecords, setRecentRecords] = useState<any[]>([]);

  useEffect(() => {
    adminService.getDashboardStats().then(setStats);
    // Load recent attendance records
    Promise.all([
      import('@/services/mockDb').then(m => m.dbAttendanceRecords),
      import('@/services/mockDb').then(m => m.dbStudents),
      import('@/services/mockDb').then(m => m.dbSessions),
      import('@/services/mockDb').then(m => m.dbCourses),
    ]).then(([records, students, sessions, courses]) => {
      const recent = records.slice(0, 7).map(r => {
        const student = students.find(s => s.id === r.studentId);
        const session = sessions.find(s => s.id === r.sessionId);
        const course = session ? courses.find(c => c.id === session.courseId) : null;
        return {
          id: r.id,
          studentName: student?.name || 'N/A',
          courseName: course?.name || 'N/A',
          courseCode: course?.courseCode || '',
          date: session?.date || '',
          time: new Date(r.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          status: r.status,
          method: 'Camera AI',
        };
      });
      setRecentRecords(recent);
    });
  }, []);

  // Chart theme config
  const gridStroke = isDark ? '#334155' : '#e0e5f2';
  const axisStroke = isDark ? '#64748B' : '#A3AED0';
  const tooltipBg = isDark ? '#1E293B' : '#ffffff';
  const tooltipBorder = isDark ? '#334155' : '#e2e8f0';

  return (
    <div>
      {/* Stat Widgets */}
      <div className="mt-3 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-3 3xl:grid-cols-6">
        <Widget
          icon={<HiOutlineUserGroup className="h-6 w-6" />}
          title={t('totalStudents')}
          subtitle={String(stats.totalStudents)}
          trend={{ value: 3.2, isPositive: true }}
        />
        <Widget
          icon={<HiOutlineClipboardCheck className="h-6 w-6" />}
          title={t('todayAttendance')}
          subtitle={String(stats.todayAttendance)}
          trend={{ value: 1.5, isPositive: true }}
        />
        <Widget
          icon={<HiOutlineExclamationCircle className="h-6 w-6" />}
          title={t('absentToday')}
          subtitle={String(stats.absentToday)}
          trend={{ value: -2.1, isPositive: false }}
        />
        <Widget
          icon={<HiOutlineBookOpen className="h-6 w-6" />}
          title={t('totalCourses')}
          subtitle={String(stats.totalCourses)}
        />
        <Widget
          icon={<HiOutlineAcademicCap className="h-6 w-6" />}
          title={t('totalTeachers')}
          subtitle={String(stats.totalTeachers)}
        />
        <Widget
          icon={<HiOutlineTrendingUp className="h-6 w-6" />}
          title={t('attendanceRate')}
          subtitle={formatPercent(stats.attendanceRate)}
          trend={{ value: 2.4, isPositive: true }}
        />
      </div>

      {/* Charts Row */}
      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Attendance Trend - Area Chart */}
        <Card className="p-6">
          <h3 className="mb-4 text-lg font-bold text-navy-700 dark:text-white">
            {t('attendanceTrend')}
          </h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
              <AreaChart data={stats.mockDailyAttendance}>
                <defs>
                  <linearGradient id="colorPresent" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorAbsent" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(d) => d.slice(5)}
                  stroke={axisStroke}
                  fontSize={12}
                />
                <YAxis stroke={axisStroke} fontSize={12} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: `1px solid ${tooltipBorder}`,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    backgroundColor: tooltipBg,
                    color: isDark ? '#E2E8F0' : '#1E293B',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="present"
                  stroke="#7C3AED"
                  fillOpacity={1}
                  fill="url(#colorPresent)"
                  strokeWidth={3}
                  name="Có mặt"
                />
                <Area
                  type="monotone"
                  dataKey="absent"
                  stroke="#EF4444"
                  fillOpacity={1}
                  fill="url(#colorAbsent)"
                  strokeWidth={2}
                  name="Vắng mặt"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Course Distribution - Bar Chart */}
        <Card className="p-6">
          <h3 className="mb-4 text-lg font-bold text-navy-700 dark:text-white">
            {t('courseDistribution')}
          </h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
              <BarChart data={stats.mockCourseDistribution} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis type="number" stroke={axisStroke} fontSize={12} />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={120}
                  stroke={axisStroke}
                  fontSize={11}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: `1px solid ${tooltipBorder}`,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    backgroundColor: tooltipBg,
                    color: isDark ? '#E2E8F0' : '#1E293B',
                  }}
                />
                <Bar dataKey="value" name="Sinh viên" radius={[0, 8, 8, 0]}>
                  {stats.mockCourseDistribution.map((_, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Recent Attendance Table */}
      <div className="mt-5">
        <Card className="w-full p-6">
          <h3 className="mb-4 text-lg font-bold text-navy-700 dark:text-white">
            {t('recentAttendance')}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-navy-700">
                  <th className="pb-3 pr-4 text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                    Sinh viên
                  </th>
                  <th className="pb-3 pr-4 text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                    Môn học
                  </th>
                  <th className="pb-3 pr-4 text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                    Ngày
                  </th>
                  <th className="pb-3 pr-4 text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                    Giờ
                  </th>
                  <th className="pb-3 pr-4 text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                    Trạng thái
                  </th>
                  <th className="pb-3 text-xs font-bold uppercase tracking-wide text-gray-600 dark:text-gray-400">
                    Phương thức
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-400 dark:text-gray-500">
                      Chưa có dữ liệu điểm danh.
                    </td>
                  </tr>
                ) : (
                  recentRecords.map((r) => (
                    <tr key={r.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/40">
                      <td className="py-3 pr-4 font-medium text-navy-700 dark:text-white">{r.studentName}</td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-400">
                        <span className="text-xs text-gray-500 dark:text-gray-500">{r.courseCode}</span>{' '}
                        {r.courseName}
                      </td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-400">{r.date}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-gray-600 dark:text-gray-400">{r.time}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium
                          ${r.status === 'present' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                            r.status === 'late' ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' :
                            'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}
                        >
                          {r.status === 'present' ? 'Có mặt' : r.status === 'late' ? 'Đi trễ' : 'Vắng mặt'}
                        </span>
                      </td>
                      <td className="py-3 text-gray-500 dark:text-gray-400">
                        <span className="inline-flex items-center gap-1 text-xs">
                          📷 {r.method}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
