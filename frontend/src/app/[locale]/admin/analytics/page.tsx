'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import {
  HiOutlineUserGroup,
  HiOutlineClipboardCheck,
  HiOutlineExclamationCircle,
  HiOutlineBookOpen,
  HiOutlineTrendingUp,
  HiOutlineSearch,
} from 'react-icons/hi';
import Card from '@/components/ui/card';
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
} from 'recharts';
import { useTheme } from '@/contexts/ThemeContext';
import type { Course } from '@/types/models';

type DailyAttendancePoint = {
  date: string;
  present: number;
  absent: number;
  late: number;
  total: number;
};

type RecentRecordRow = {
  id: string;
  studentName: string;
  studentId: string;
  date: string;
  time: string;
  status: 'present' | 'late' | 'absent';
  method: string;
};

type StudentSummaryRow = {
  id: string;
  studentName: string;
  studentId: string;
  present: number;
  late: number;
  absent: number;
  rate: number; // percent 0-100
};

export default function AdminAnalytics() {
  const tNav = useTranslations('nav');
  const tDashboard = useTranslations('dashboard');
  const tAttendance = useTranslations('attendance');
  const tAnalytics = useTranslations('analytics');
  const tCommon = useTranslations('common');
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [courses, setCourses] = useState<(Course & { teacherName: string; studentCount: number })[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showStudentList, setShowStudentList] = useState(false);

  const [stats, setStats] = useState({
    totalStudents: 0,
    totalSessions: 0,
    todayAttendance: 0,
    absentToday: 0,
    attendanceRate: 0, // percent 0-100
    dailyAttendance: [] as DailyAttendancePoint[],
    presentTotal: 0,
    lateTotal: 0,
    absentTotal: 0,
  });
  const [recentRecords, setRecentRecords] = useState<RecentRecordRow[]>([]);
  const [studentSummary, setStudentSummary] = useState<StudentSummaryRow[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    adminService.getAllCourses().then((data) => {
      setCourses(data);
      if (data.length > 0) {
        setSelectedCourseId(data[0].id);
      } else {
        setLoading(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedCourseId) return;

    Promise.all([
      adminService.getCourseStudents(selectedCourseId),
      adminService.getCourseSessions(selectedCourseId),
      import('@/services/mockDb').then((m) => ({
        records: m.dbAttendanceRecords,
        students: m.dbStudents,
        sessions: m.dbSessions,
      })),
    ]).then(([studentsInCourse, sessionsInCourse, db]) => {
      const totalStudents = studentsInCourse.length;
      const sessionIds = sessionsInCourse.map((s) => s.id);
      const courseRecords = db.records.filter((r) => sessionIds.includes(r.sessionId));

      const statusByKey = new Map<string, 'present' | 'late' | 'absent'>();
      courseRecords.forEach((r) => {
        statusByKey.set(`${r.sessionId}:${r.studentId}`, r.status);
      });

      const sortedSessions = [...sessionsInCourse].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );

      const dailyAttendance: DailyAttendancePoint[] = sortedSessions.slice(-7).map((sess) => {
        const sessRecords = courseRecords.filter((r) => r.sessionId === sess.id);
        const present = sessRecords.filter(
          (r) => r.status === 'present' || r.status === 'late'
        ).length;
        const late = sessRecords.filter((r) => r.status === 'late').length;
        const absentExplicit = sessRecords.filter((r) => r.status === 'absent').length;
        const missing = Math.max(0, totalStudents - sessRecords.length);
        const absent = absentExplicit + missing;

        return {
          date: sess.date,
          present,
          absent,
          late,
          total: totalStudents,
        };
      });

      const presentTotal = courseRecords.filter((r) => r.status === 'present').length;
      const lateTotal = courseRecords.filter((r) => r.status === 'late').length;
      const absentExplicitTotal = courseRecords.filter((r) => r.status === 'absent').length;

      const totalPossible = totalStudents * sessionsInCourse.length;
      const missingTotal = Math.max(
        0,
        totalPossible - (presentTotal + lateTotal + absentExplicitTotal)
      );
      const absentTotal = absentExplicitTotal + missingTotal;

      const attendanceRate = totalPossible > 0
        ? ((presentTotal + lateTotal) / totalPossible) * 100
        : 0;

      const today = new Date().toISOString().split('T')[0];
      const todaySessions = sessionsInCourse.filter((s) => s.date === today);
      const todaySessionIds = todaySessions.map((s) => s.id);
      const todayRecords = courseRecords.filter((r) => todaySessionIds.includes(r.sessionId));

      const todayPresent = todayRecords.filter(
        (r) => r.status === 'present' || r.status === 'late'
      ).length;
      const todayAbsentExplicit = todayRecords.filter((r) => r.status === 'absent').length;
      const todayTotalPossible = totalStudents * todaySessions.length;
      const todayMissing = Math.max(0, todayTotalPossible - todayRecords.length);
      const todayAbsent = todayAbsentExplicit + todayMissing;

      const recent = [...courseRecords]
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        )
        .slice(0, 15) // Get more recent records since we will scroll
        .map((r) => {
          const student = db.students.find((s) => s.id === r.studentId);
          const session = db.sessions.find((s) => s.id === r.sessionId);
          return {
            id: r.id,
            studentName: student?.name || 'N/A',
            studentId: student?.studentId || '',
            date: session?.date || '',
            time: new Date(r.timestamp).toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            status: r.status,
            method: 'Camera AI',
          };
        });

      const sessionsCount = sessionsInCourse.length;
      const summary: StudentSummaryRow[] = studentsInCourse
        .map((s) => {
          let present = 0;
          let late = 0;
          let absent = 0;

          sessionsInCourse.forEach((sess) => {
            const status = statusByKey.get(`${sess.id}:${s.id}`);
            if (status === 'present') present += 1;
            else if (status === 'late') late += 1;
            else absent += 1;
          });

          const rate = sessionsCount > 0 ? ((present + late) / sessionsCount) * 100 : 0;

          return {
            id: s.id,
            studentName: s.name,
            studentId: s.studentId,
            present,
            late,
            absent,
            rate,
          };
        })
        .sort((a, b) => b.rate - a.rate);

      setStats({
        totalStudents,
        totalSessions: sessionsInCourse.length,
        todayAttendance: todayPresent,
        absentToday: todayAbsent,
        attendanceRate,
        dailyAttendance,
        presentTotal,
        lateTotal,
        absentTotal,
      });
      setRecentRecords(recent);
      setStudentSummary(summary);
      setLoading(false);
    });
  }, [selectedCourseId]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId),
    [courses, selectedCourseId]
  );

  const warningStudents = useMemo(() => {
    return studentSummary.map(s => {
      const equivalentAbsents = s.absent + Math.floor(s.late / 2);
      return { ...s, days: equivalentAbsents };
    }).filter(s => s.days >= 3).sort((a, b) => b.days - a.days);
  }, [studentSummary]);

  const filteredRecentRecords = useMemo(() => {
    return recentRecords.filter(r => 
      r.studentName.toLowerCase().includes(searchTerm.toLowerCase()) || 
      r.studentId.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [recentRecords, searchTerm]);



  // Chart theme config
  const gridStroke = isDark ? '#334155' : '#e0e5f2';
  const axisStroke = isDark ? '#64748B' : '#A3AED0';
  const tooltipBg = isDark ? '#1E293B' : '#ffffff';
  const tooltipBorder = isDark ? '#334155' : '#e2e8f0';

  if (loading && courses.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-100px)] w-full overflow-hidden pt-6">
      
      {/* 0. Course Filter */}
      <Card className="mb-4 p-4 w-full flex-shrink-0">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <h3 className="text-base font-bold text-navy-700 dark:text-white whitespace-nowrap">{tAttendance('course')}:</h3>
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full sm:max-w-[520px] rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-navy-700 outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-white"
            disabled={courses.length === 0}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* 1. Header Section: Mini Stats */}
      <Card className="mb-4 p-3 flex-shrink-0">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div>
              <h3 className="text-lg font-bold text-navy-700 dark:text-white leading-tight">
                {tNav('analytics')}
              </h3>
              {selectedCourse && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {selectedCourse.courseCode} - GV: {selectedCourse.teacherName}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-6 gap-2 flex-grow max-w-4xl">
            <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 flex items-center gap-2">
              <div className="rounded-full bg-brand-50 dark:bg-navy-700 p-1.5">
                <HiOutlineUserGroup className="h-4 w-4 text-brand-500 dark:text-white" />
              </div>
              <div>
                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{tDashboard('totalStudents')}</p>
                <p className="text-sm font-bold text-navy-700 dark:text-white">{stats.totalStudents}</p>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 flex items-center gap-2">
              <div className="rounded-full bg-brand-50 dark:bg-navy-700 p-1.5">
                <HiOutlineBookOpen className="h-4 w-4 text-brand-500 dark:text-white" />
              </div>
              <div>
                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{tDashboard('totalSessions')}</p>
                <p className="text-sm font-bold text-navy-700 dark:text-white">{stats.totalSessions}</p>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 flex items-center gap-2">
              <div className="rounded-full bg-brand-50 dark:bg-navy-700 p-1.5">
                <HiOutlineClipboardCheck className="h-4 w-4 text-brand-500 dark:text-white" />
              </div>
              <div>
                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{tDashboard('todayAttendance')}</p>
                <p className="text-sm font-bold text-navy-700 dark:text-white">{stats.todayAttendance}</p>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 flex items-center gap-2">
              <div className="rounded-full bg-brand-50 dark:bg-navy-700 p-1.5">
                <HiOutlineExclamationCircle className="h-4 w-4 text-brand-500 dark:text-white" />
              </div>
              <div>
                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{tDashboard('absentToday')}</p>
                <p className="text-sm font-bold text-navy-700 dark:text-white">{stats.absentToday}</p>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-navy-900 rounded-lg p-2 flex items-center gap-2">
              <div className="rounded-full bg-brand-50 dark:bg-navy-700 p-1.5">
                <HiOutlineTrendingUp className="h-4 w-4 text-brand-500 dark:text-white" />
              </div>
              <div>
                <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{tDashboard('attendanceRate')}</p>
                <p className="text-sm font-bold text-navy-700 dark:text-white">{formatPercent(stats.attendanceRate)}</p>
              </div>
            </div>
            <button
              onClick={() => setShowStudentList(true)}
              className="bg-brand-50 hover:bg-brand-100 dark:bg-navy-700 dark:hover:bg-navy-600 transition-colors rounded-lg p-2 flex flex-col items-center justify-center gap-1 border border-brand-200 dark:border-navy-600"
            >
              <HiOutlineUserGroup className="h-4 w-4 text-brand-500 dark:text-white" />
              <span className="text-[10px] font-bold text-brand-600 dark:text-brand-400">{tAnalytics('studentList')}</span>
            </button>
          </div>
        </div>
      </Card>

      {/* 2. Main Dashboard Layout */}
      <div className="flex-grow grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0">
        
        {/* Left Column: Charts */}
        <div className="lg:col-span-5 flex flex-col gap-4 min-h-0">
          <Card className="p-4 flex-grow min-h-0 flex flex-col">
            <h3 className="mb-2 text-sm font-bold text-navy-700 dark:text-white flex-shrink-0">
              {tDashboard('attendanceTrend')}
            </h3>
            <div className="flex-grow w-full min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.dailyAttendance} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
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
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(d) => d.slice(5)}
                    stroke={axisStroke}
                    fontSize={10}
                    tickLine={false}
                  />
                  <YAxis stroke={axisStroke} fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: `1px solid ${tooltipBorder}`,
                      backgroundColor: tooltipBg,
                      color: isDark ? '#E2E8F0' : '#1E293B',
                      fontSize: '12px'
                    }}
                    itemStyle={{ color: isDark ? '#E2E8F0' : '#1E293B' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="present"
                    stroke="#7C3AED"
                    fillOpacity={1}
                    fill="url(#colorPresent)"
                    strokeWidth={2}
                    name={tAttendance('present')}
                  />
                  <Area
                    type="monotone"
                    dataKey="absent"
                    stroke="#EF4444"
                    fillOpacity={1}
                    fill="url(#colorAbsent)"
                    strokeWidth={2}
                    name={tAttendance('absent')}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-4 flex-grow min-h-0 flex flex-col overflow-hidden">
            <h3 className="text-sm font-bold text-red-500 dark:text-red-400 mb-1 flex items-center gap-2 flex-shrink-0">
              <HiOutlineExclamationCircle className="h-4 w-4" />
              {tAnalytics('warningAbsent')}
            </h3>
            <div className="text-[10px] text-gray-500 dark:text-gray-400 mb-3 italic flex-shrink-0">
              {tAnalytics('warningAbsentRule')}
            </div>
            <div className="flex-grow overflow-y-auto pr-1">
              {warningStudents.length === 0 ? (
                <div className="text-center py-4 text-xs text-gray-400 dark:text-gray-500">
                  {tAnalytics('noWarning')}
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {warningStudents.map((s) => (
                    <li key={s.id} className="flex justify-between items-center p-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50">
                      <span className="font-medium text-red-800 dark:text-red-300 text-xs truncate mr-2">{s.studentName}</span>
                      <span className="font-bold text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/50 px-2 py-0.5 rounded text-[10px] whitespace-nowrap">
                        {s.days} {tAnalytics('absentCount')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>

        {/* Right Column: Tables */}
        <div className="lg:col-span-7 flex flex-col gap-4 min-h-0">

          <Card className="p-0 flex-grow min-h-0 flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 dark:border-navy-700 flex justify-between items-center bg-white dark:bg-navy-800 z-10 flex-shrink-0">
              <h3 className="text-sm font-bold text-navy-700 dark:text-white">
                {tDashboard('recentAttendance')}
              </h3>
              <div className="relative w-48">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <HiOutlineSearch className="h-3.5 w-3.5 text-gray-400" />
                </div>
                <input
                  type="text"
                  placeholder={tCommon('search')}
                  className="block w-full pl-9 pr-3 py-1 border border-gray-200 dark:border-navy-700 rounded-lg text-[10px] bg-gray-50 dark:bg-navy-900 text-navy-700 dark:text-white outline-none focus:border-brand-500 transition-colors"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <div className="flex-grow overflow-auto relative">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-white/95 dark:bg-navy-800/95 backdrop-blur z-10">
                  <tr className="border-b border-gray-200 dark:border-navy-700 shadow-sm">
                    <th className="px-4 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {tAttendance('student')}
                    </th>
                    <th className="px-2 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {tAttendance('time')}
                    </th>
                    <th className="px-2 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {tCommon('status')}
                    </th>
                    <th className="px-4 py-2 text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 text-right">
                      {tAnalytics('method')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecentRecords.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-xs text-gray-400 dark:text-gray-500">
                        {tAnalytics('noRecordData')}
                      </td>
                    </tr>
                  ) : (
                    filteredRecentRecords.map((r) => (
                      <tr key={r.id} className="border-b border-gray-50 dark:border-navy-700/50 hover:bg-gray-50 dark:hover:bg-navy-700/40">
                        <td className="px-4 py-2">
                          <p className="font-medium text-navy-700 dark:text-white text-xs truncate max-w-[120px]">{r.studentName}</p>
                          <p className="font-mono text-[10px] text-gray-500 dark:text-gray-400">{r.studentId}</p>
                        </td>
                        <td className="px-2 py-2">
                          <p className="text-xs text-gray-700 dark:text-gray-300">{r.date}</p>
                          <p className="font-mono text-[10px] text-gray-500 dark:text-gray-400">{r.time}</p>
                        </td>
                        <td className="px-2 py-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap
                            ${r.status === 'present' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                              r.status === 'late' ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' :
                              'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}
                          >
                            {r.status === 'present' ? tAttendance('present') : r.status === 'late' ? tAttendance('late') : tAttendance('absent')}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right text-gray-500 dark:text-gray-400 text-[10px]">
                          📷 {r.method}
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
      
      {showStudentList && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 dark:bg-navy-900/80 p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-navy-800 rounded-2xl shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-navy-700">
              <div>
                <h3 className="text-lg font-bold text-navy-700 dark:text-white">
                  {tAnalytics('studentList')}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {tAnalytics('sortByRate')}
                </p>
              </div>
              <button 
                onClick={() => setShowStudentList(false)}
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-navy-700 text-gray-500 dark:text-gray-400 transition-colors"
              >
                ✕
              </button>
            </div>
            <div className="flex-grow overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-white dark:bg-navy-800 z-10 shadow-sm">
                  <tr className="border-b border-gray-200 dark:border-navy-700">
                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {tAttendance('student')}
                    </th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 text-center">
                      {tAttendance('present')}
                    </th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 text-center">
                      {tAttendance('late')}
                    </th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 text-center">
                      {tAttendance('absent')}
                    </th>
                    <th className="px-6 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 text-right">
                      %
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {studentSummary.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-sm text-gray-400 dark:text-gray-500">
                        {tAnalytics('noStudentData')}
                      </td>
                    </tr>
                  ) : (
                    studentSummary.map((s) => (
                      <tr
                        key={s.id}
                        className="border-b border-gray-50 dark:border-navy-700/50 hover:bg-gray-50 dark:hover:bg-navy-700/40"
                      >
                        <td className="px-6 py-4">
                          <p className="font-medium text-navy-700 dark:text-white text-sm">{s.studentName}</p>
                          <p className="font-mono text-xs text-gray-500 dark:text-gray-400">{s.studentId}</p>
                        </td>
                        <td className="px-4 py-4 text-center font-semibold text-green-600 dark:text-green-400">
                          {s.present}
                        </td>
                        <td className="px-4 py-4 text-center font-semibold text-yellow-600 dark:text-yellow-400">
                          {s.late}
                        </td>
                        <td className="px-4 py-4 text-center font-semibold text-red-600 dark:text-red-400">
                          {s.absent}
                        </td>
                        <td className="px-6 py-4 text-right font-bold text-brand-500 dark:text-brand-400 text-base">
                          {formatPercent(s.rate)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
