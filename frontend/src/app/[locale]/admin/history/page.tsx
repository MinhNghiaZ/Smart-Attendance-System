'use client';

import { useState, useEffect, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import Card from '@/components/ui/card';
import { HiOutlineFilter, HiOutlineCalendar, HiOutlinePhotograph, HiOutlineSearch, HiOutlineClock, HiOutlineCheckCircle, HiOutlineExclamation, HiOutlineXCircle } from 'react-icons/hi';
import type { Course, ClassSession, AttendanceRecord, Student } from '@/types/models';

export default function AdminHistoryPage() {
  const tHistory = useTranslations('history');
  const tDashboard = useTranslations('dashboard');
  const tAttendance = useTranslations('attendance');
  const tCommon = useTranslations('common');
  const tAnalytics = useTranslations('analytics');
  
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    Promise.all([
      import('@/services/mockDb').then(m => m.dbCourses),
      import('@/services/mockDb').then(m => m.dbSessions),
      import('@/services/mockDb').then(m => m.dbAttendanceRecords),
      import('@/services/mockDb').then(m => m.dbStudents),
    ]).then(([c, s, r, st]) => {
      setCourses(c);
      setSessions(s);
      setRecords(r);
      setStudents(st);
      setLoading(false);
    });
  }, []);

  // Enrich records with student/session/course info
  const enrichedRecords = useMemo(() => {
    return records.map(r => {
      const student = students.find(s => s.id === r.studentId);
      const session = sessions.find(s => s.id === r.sessionId);
      const course = session ? courses.find(c => c.id === session.courseId) : null;
      return {
        ...r,
        studentName: student?.name || 'N/A',
        studentCode: student?.studentId || '',
        courseName: course?.name || 'N/A',
        courseCode: course?.courseCode || '',
        courseId: course?.id || '',
        sessionDate: session?.date || '',
        sessionTime: session ? `${session.startTime} - ${session.endTime}` : '',
        checkInTime: new Date(r.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };
    });
  }, [records, students, sessions, courses]);

  // Apply filters
  const filteredRecords = useMemo(() => {
    return enrichedRecords.filter(r => {
      if (selectedCourseId !== 'all' && r.courseId !== selectedCourseId) return false;
      if (selectedDate && r.sessionDate !== selectedDate) return false;
      if (selectedStatus !== 'all' && r.status !== selectedStatus) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        if (!r.studentName.toLowerCase().includes(q) && !r.studentCode.toLowerCase().includes(q)) return false;
      }
      return true;
    }).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [enrichedRecords, selectedCourseId, selectedDate, selectedStatus, searchTerm]);

  // Unique dates from sessions for the date picker datalist
  const availableDates = useMemo(() => {
    return [...new Set(sessions.map(s => s.date))].sort().reverse();
  }, [sessions]);

  // Stats summary
  const stats = useMemo(() => {
    const total = filteredRecords.length;
    const present = filteredRecords.filter(r => r.status === 'present').length;
    const late = filteredRecords.filter(r => r.status === 'late').length;
    const absent = filteredRecords.filter(r => r.status === 'absent').length;
    return { total, present, late, absent };
  }, [filteredRecords]);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="p-2 pt-6">
      {/* Page Header */}
      <Card className="mb-5 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-navy-700 dark:text-white flex items-center gap-2">
              <HiOutlinePhotograph className="h-6 w-6 text-brand-500" />
              {tHistory('title')}
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {tHistory('subtitle')}
            </p>
          </div>
        </div>
      </Card>

      {/* Summary Cards */}
      <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="p-4 flex flex-col items-center justify-center border-b-4 border-b-brand-500">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{tHistory('totalRecords')}</p>
          <p className="mt-1 text-2xl font-black text-navy-700 dark:text-white">{stats.total}</p>
        </Card>
        <Card className="p-4 flex flex-col items-center justify-center border-b-4 border-b-green-500">
          <p className="text-[10px] font-bold uppercase tracking-wider text-green-600 dark:text-green-400">{tAttendance('present')}</p>
          <p className="mt-1 text-2xl font-black text-green-600 dark:text-green-400">{stats.present}</p>
        </Card>
        <Card className="p-4 flex flex-col items-center justify-center border-b-4 border-b-yellow-500">
          <p className="text-[10px] font-bold uppercase tracking-wider text-yellow-600 dark:text-yellow-400">{tAttendance('late')}</p>
          <p className="mt-1 text-2xl font-black text-yellow-600 dark:text-yellow-400">{stats.late}</p>
        </Card>
        <Card className="p-4 flex flex-col items-center justify-center border-b-4 border-b-red-500">
          <p className="text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400">{tAttendance('absent')}</p>
          <p className="mt-1 text-2xl font-black text-red-600 dark:text-red-400">{stats.absent}</p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2 text-sm font-bold text-navy-700 dark:text-white shrink-0">
            <HiOutlineFilter className="h-5 w-5 text-brand-500" />
            {tCommon('filter')}:
          </div>

          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Search */}
            <div className="relative">
              <HiOutlineSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder={tCommon('search')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white dark:placeholder-gray-500"
              />
            </div>

            {/* Course filter */}
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
            >
              <option value="all">{tCommon('all')} {tAttendance('course')}</option>
              {courses.map(c => (
                <option key={c.id} value={c.id}>{c.courseCode} — {c.name}</option>
              ))}
            </select>

            {/* Date filter */}
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
            >
              <option value="">{tCommon('all')} {tAttendance('date')}</option>
              {availableDates.map(d => (
                <option key={d} value={d}>{new Date(d).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })}</option>
              ))}
            </select>

            {/* Status filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
            >
              <option value="all">{tCommon('all')} {tCommon('status')}</option>
              <option value="present">✅ {tAttendance('present')}</option>
              <option value="late">⏰ {tAttendance('late')}</option>
              <option value="absent">❌ {tAttendance('absent')}</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Results Table */}
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-navy-700 dark:text-white">
            {tCommon('confirm')}: {filteredRecords.length} {tHistory('records')}
          </h3>
          {(selectedCourseId !== 'all' || selectedDate || selectedStatus !== 'all' || searchTerm) && (
            <button
              onClick={() => { setSelectedCourseId('all'); setSelectedDate(''); setSelectedStatus('all'); setSearchTerm(''); }}
              className="text-xs font-bold text-brand-500 hover:text-brand-600 transition-colors"
            >
              {tCommon('all')}
            </button>
          )}
        </div>

        {filteredRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400 dark:text-gray-500">
            <HiOutlineCalendar className="mb-3 h-12 w-12 opacity-20" />
            <p className="text-sm font-medium">{tCommon('noData')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-navy-700">
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">#</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tAttendance('student')}</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tAttendance('course')}</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tAttendance('date')}</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tAttendance('checkIn')}</th>
                  <th className="px-3 py-3 text-right text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCommon('status')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((r, idx) => (
                  <tr key={r.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/40">
                    <td className="px-3 py-4 text-gray-400 font-mono text-xs">{idx + 1}</td>
                    <td className="px-3 py-4">
                      <div className="font-bold text-navy-700 dark:text-white">{r.studentName}</div>
                      <div className="text-[10px] font-mono text-gray-500">{r.studentCode}</div>
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-brand-500">{r.courseCode}</span>
                        <span className="text-[10px] text-gray-500 truncate max-w-[150px]">{r.courseName}</span>
                      </div>
                    </td>
                    <td className="px-3 py-4">
                      <div className="flex flex-col">
                        <span className="text-xs font-medium text-navy-700 dark:text-gray-300">{r.sessionDate}</span>
                        <span className="text-[10px] text-gray-500 flex items-center gap-1"><HiOutlineClock className="h-3 w-3" /> {r.sessionTime}</span>
                      </div>
                    </td>
                    <td className="px-3 py-4 font-mono text-xs text-gray-600 dark:text-gray-400">
                      {r.checkInTime}
                    </td>
                    <td className="px-3 py-4 text-right">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase
                        ${r.status === 'present' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                          r.status === 'late' ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' :
                          'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}
                      >
                        {r.status === 'present' ? <HiOutlineCheckCircle className="h-3 w-3" /> : r.status === 'late' ? <HiOutlineExclamation className="h-3 w-3" /> : <HiOutlineXCircle className="h-3 w-3" />}
                        {r.status === 'present' ? tAttendance('present') : r.status === 'late' ? tAttendance('late') : tAttendance('absent')}
                      </span>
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
