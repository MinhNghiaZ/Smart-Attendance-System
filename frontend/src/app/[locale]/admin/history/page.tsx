'use client';

import { useState, useEffect, useMemo } from 'react';
import Card from '@/components/ui/card';
import { HiOutlineFilter, HiOutlineCalendar, HiOutlinePhotograph, HiOutlineSearch } from 'react-icons/hi';
import type { Course, ClassSession, AttendanceRecord, Student } from '@/types/models';

export default function AdminHistoryPage() {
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
        checkInTime: new Date(r.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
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
    <div className="p-2">
      {/* Page Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-navy-700 dark:text-white flex items-center gap-3">
          <HiOutlinePhotograph className="h-7 w-7 text-brand-500" />
          Lịch sử Điểm danh
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Tra cứu và lọc toàn bộ dữ liệu điểm danh theo lớp, ngày, trạng thái.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="p-4 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Tổng bản ghi</p>
          <p className="mt-1 text-2xl font-bold text-navy-700 dark:text-white">{stats.total}</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-green-600 dark:text-green-400">Có mặt</p>
          <p className="mt-1 text-2xl font-bold text-green-600 dark:text-green-400">{stats.present}</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-yellow-600 dark:text-yellow-400">Đi trễ</p>
          <p className="mt-1 text-2xl font-bold text-yellow-600 dark:text-yellow-400">{stats.late}</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-red-600 dark:text-red-400">Vắng mặt</p>
          <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400">{stats.absent}</p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy-700 dark:text-white">
            <HiOutlineFilter className="h-5 w-5 text-brand-500" />
            Bộ lọc:
          </div>

          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Search */}
            <div className="relative">
              <HiOutlineSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Tìm sinh viên..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-800 dark:text-white dark:placeholder-gray-500"
              />
            </div>

            {/* Course filter */}
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-800 dark:text-white"
            >
              <option value="all">Tất cả môn học</option>
              {courses.map(c => (
                <option key={c.id} value={c.id}>{c.courseCode} — {c.name}</option>
              ))}
            </select>

            {/* Date filter */}
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-800 dark:text-white"
            >
              <option value="">Tất cả ngày</option>
              {availableDates.map(d => (
                <option key={d} value={d}>{new Date(d).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })}</option>
              ))}
            </select>

            {/* Status filter */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-800 dark:text-white"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="present">✅ Có mặt</option>
              <option value="late">⏰ Đi trễ</option>
              <option value="absent">❌ Vắng mặt</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Results Table */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-navy-700 dark:text-white">
            Kết quả ({filteredRecords.length} bản ghi)
          </h3>
          {(selectedCourseId !== 'all' || selectedDate || selectedStatus !== 'all' || searchTerm) && (
            <button
              onClick={() => { setSelectedCourseId('all'); setSelectedDate(''); setSelectedStatus('all'); setSearchTerm(''); }}
              className="text-xs text-brand-500 hover:text-brand-600 hover:underline transition-colors"
            >
              Xoá bộ lọc
            </button>
          )}
        </div>

        {filteredRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400 dark:text-gray-500">
            <HiOutlineCalendar className="mb-3 h-12 w-12" />
            <p className="text-sm font-medium">Không tìm thấy bản ghi nào.</p>
            <p className="mt-1 text-xs">Thử thay đổi bộ lọc hoặc chọn lớp/ngày khác.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-navy-700">
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">#</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Sinh viên</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">MSSV</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Môn học</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Ngày</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Buổi</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Check-in</th>
                  <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((r, idx) => (
                  <tr key={r.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/40">
                    <td className="px-3 py-3 text-gray-400 dark:text-gray-500">{idx + 1}</td>
                    <td className="px-3 py-3 font-medium text-navy-700 dark:text-white">{r.studentName}</td>
                    <td className="px-3 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">{r.studentCode}</td>
                    <td className="px-3 py-3 text-gray-600 dark:text-gray-400">
                      <span className="mr-1 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-600 dark:bg-brand-900/30 dark:text-brand-400">
                        {r.courseCode}
                      </span>
                      {r.courseName}
                    </td>
                    <td className="px-3 py-3 text-gray-600 dark:text-gray-400">
                      {r.sessionDate ? new Date(r.sessionDate).toLocaleDateString('vi-VN') : '—'}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">{r.sessionTime}</td>
                    <td className="px-3 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">{r.checkInTime}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium
                        ${r.status === 'present' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                          r.status === 'late' ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' :
                          'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}
                      >
                        {r.status === 'present' ? 'Có mặt' : r.status === 'late' ? 'Đi trễ' : 'Vắng mặt'}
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
