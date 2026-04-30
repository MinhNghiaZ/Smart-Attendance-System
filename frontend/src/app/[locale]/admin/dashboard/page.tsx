'use client';

import { useState, useEffect, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { adminService } from '../services/adminService';
import type { Course, Student, ClassSession, AttendanceRecord } from '@/types/models';
import Card from '@/components/ui/card';
import {
  HiOutlineClipboardList,
  HiOutlineChartPie,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineCheckCircle,
  HiOutlineClock,
  HiOutlineXCircle,
  HiOutlineSearch,
} from 'react-icons/hi';

export default function AdminAttendancePage() {
  const tDashboard = useTranslations('dashboard');
  const tAttendance = useTranslations('attendance');
  const tCommon = useTranslations('common');
  const tStudents = useTranslations('students');

  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  
  // Data for the selected course
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  
  const [currentDayIndex, setCurrentDayIndex] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Load courses
  useEffect(() => {
    adminService.getAllCourses().then(data => {
      setCourses(data);
      if (data.length > 0) {
        setSelectedCourseId(data[0].id);
      }
      setLoading(false);
    });
  }, []);

  // Load course details
  useEffect(() => {
    if (!selectedCourseId) return;
    
    Promise.all([
      adminService.getCourseSessions(selectedCourseId),
      adminService.getCourseStudents(selectedCourseId),
      import('@/services/mockDb').then(m => {
        const sessionIds = m.dbSessions
          .filter(s => s.courseId === selectedCourseId)
          .map(s => s.id);
        return m.dbAttendanceRecords.filter(r => sessionIds.includes(r.sessionId));
      })
    ]).then(([sessData, studentsData, attData]) => {
      // Sort sessions by date descending
      const sortedSessions = [...sessData].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setSessions(sortedSessions);
      setStudents(studentsData);
      setAttendanceRecords(attData);
      setCurrentDayIndex(0);
      setLoading(false);
    });
  }, [selectedCourseId]);

  const activeSession = sessions[currentDayIndex];
  
  // Calculate day records
  const dayRecords = useMemo(() => {
    if (!activeSession) return [];
    
    return students
      .filter(student => 
        student.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        student.studentId.toLowerCase().includes(searchTerm.toLowerCase())
      )
      .map(student => {
        const record = attendanceRecords.find(r => r.studentId === student.id && r.sessionId === activeSession.id);
        return {
          student,
          recordId: record?.id,
          status: record ? record.status : 'absent',
          time: record ? new Date(record.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '--:--',
          confidence: record ? '98.50%' : '0.00%'
        };
      }).sort((a, b) => a.student.name.localeCompare(b.student.name));
  }, [activeSession, students, attendanceRecords, searchTerm]);

  // Handle Radio Change
  const handleStatusChange = async (studentId: string, newStatus: 'present' | 'late' | 'absent') => {
    if (!activeSession) return;
    
    // Optimistic update
    setAttendanceRecords(prev => {
      const existing = prev.find(r => r.studentId === studentId && r.sessionId === activeSession.id);
      if (existing) {
        return prev.map(r => r.id === existing.id ? { ...r, status: newStatus } : r);
      } else {
        return [...prev, {
          id: `new_${Date.now()}`,
          studentId,
          sessionId: activeSession.id,
          status: newStatus,
          timestamp: new Date().toISOString()
        }];
      }
    });

    await adminService.updateAttendanceStatus(activeSession.id, studentId, newStatus);
  };

  // Calculate Stats
  const subjectStats = useMemo(() => {
    let present = 0, late = 0, absent = 0;
    attendanceRecords.forEach(r => {
      if (r.status === 'present') present++;
      else if (r.status === 'late') late++;
      else absent++;
    });
    const totalPossible = students.length * sessions.length;
    absent += (totalPossible - (present + late + absent));
    
    const rate = totalPossible > 0 ? Math.round(((present + late) / totalPossible) * 100) : 0;
    
    return { totalSessions: sessions.length, totalStudents: students.length, present, late, absent, rate };
  }, [attendanceRecords, students.length, sessions.length]);



  if (loading && !courses.length) {
    return <div className="flex h-[60vh] items-center justify-center"><div className="animate-spin h-8 w-8 border-4 border-brand-500 border-t-transparent rounded-full"></div></div>;
  }

  const selectedCourse = courses.find(c => c.id === selectedCourseId);

  return (
    <div className="p-2 pt-6">
      {/* Subject Filter */}
      <Card className="mb-5 p-4 w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <h3 className="text-base font-bold text-navy-700 dark:text-white whitespace-nowrap">{tAttendance('course')}:</h3>
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full sm:max-w-[520px] rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-navy-700 outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-white"
            disabled={courses.length === 0}
          >
            {courses.map(c => (
              <option key={c.id} value={c.id}>
                {c.courseCode} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <Card className="p-4 h-full">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-4">
              <h3 className="text-base font-bold text-navy-700 dark:text-white flex items-center gap-2">
                <HiOutlineClipboardList className="h-5 w-5 text-brand-500" />
                {tAttendance('takeAttendance')}
              </h3>

              <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                <div className="relative w-full sm:w-48">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <HiOutlineSearch className="h-4 w-4 text-gray-400" />
                  </div>
                  <input
                    type="text"
                    placeholder={tCommon('search')}
                    className="block w-full pl-10 pr-3 py-1.5 border border-gray-200 dark:border-navy-700 rounded-lg text-xs bg-gray-50 dark:bg-navy-900 text-navy-700 dark:text-white outline-none focus:border-brand-500 transition-colors"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>

                {sessions.length > 0 && (
                  <div className="flex items-center gap-2 rounded-lg bg-gray-50 dark:bg-navy-900 px-3 py-1.5 border border-gray-200 dark:border-navy-700">
                    <button
                      className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-navy-700 disabled:opacity-40 transition-colors"
                      onClick={() => setCurrentDayIndex(i => Math.min(sessions.length - 1, i + 1))}
                      disabled={currentDayIndex >= sessions.length - 1}
                    >
                      <HiOutlineChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="font-semibold text-brand-500 dark:text-brand-400 min-w-[100px] text-center text-sm">
                      {new Date(activeSession.date).toLocaleDateString()}
                    </span>
                    <button
                      className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-navy-700 disabled:opacity-40 transition-colors"
                      onClick={() => setCurrentDayIndex(i => Math.max(0, i - 1))}
                      disabled={currentDayIndex === 0}
                    >
                      <HiOutlineChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {sessions.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-gray-400 dark:text-gray-500">
                {tCommon('noData')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-navy-700">
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">#</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tAttendance('student')}</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tStudents('studentId')}</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tAttendance('time')}</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 text-center">{tCommon('status')}</th>
                      <th className="px-3 py-3 text-center">
                        <HiOutlineCheckCircle className="h-5 w-5 text-green-500 mx-auto" title={tAttendance('present')} />
                      </th>
                      <th className="px-3 py-3 text-center">
                        <HiOutlineClock className="h-5 w-5 text-yellow-500 mx-auto" title={tAttendance('late')} />
                      </th>
                      <th className="px-3 py-3 text-center">
                        <HiOutlineXCircle className="h-5 w-5 text-red-500 mx-auto" title={tAttendance('absent')} />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {dayRecords.map((r, idx) => (
                      <tr key={r.student.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/40">
                        <td className="px-3 py-3 text-gray-400 dark:text-gray-500">{idx + 1}</td>
                        <td className="px-3 py-3 font-medium text-navy-700 dark:text-white">{r.student.name}</td>
                        <td className="px-3 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">{r.student.studentId}</td>
                        <td className="px-3 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">{r.time}</td>
                        <td className="px-3 py-3 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                            ${r.status === 'present' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 
                              r.status === 'late' ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' : 
                              'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}>
                            {r.status === 'present' ? tAttendance('present') : r.status === 'late' ? tAttendance('late') : tAttendance('absent')}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center">
                          <input
                            type="radio"
                            name={`status-${r.student.id}`}
                            checked={r.status === 'present'}
                            onChange={() => handleStatusChange(r.student.id, 'present')}
                            className="h-4 w-4 cursor-pointer accent-green-500"
                          />
                        </td>
                        <td className="px-3 py-3 text-center">
                          <input
                            type="radio"
                            name={`status-${r.student.id}`}
                            checked={r.status === 'late'}
                            onChange={() => handleStatusChange(r.student.id, 'late')}
                            className="h-4 w-4 cursor-pointer accent-yellow-500"
                          />
                        </td>
                        <td className="px-3 py-3 text-center">
                          <input
                            type="radio"
                            name={`status-${r.student.id}`}
                            checked={r.status === 'absent'}
                            onChange={() => handleStatusChange(r.student.id, 'absent')}
                            className="h-4 w-4 cursor-pointer accent-red-500"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-1 flex flex-col gap-5">
          <Card className="p-5">
            <h3 className="text-base font-bold text-navy-700 dark:text-white mb-4 flex items-center gap-2">
              <HiOutlineChartPie className="h-5 w-5 text-brand-500" />
              {tDashboard('weeklyOverview')}
            </h3>
            <div className="rounded-xl border border-gray-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-4">
              <div className="font-semibold text-brand-500 dark:text-brand-400 mb-3 border-b border-gray-200 dark:border-navy-700 pb-2 text-sm">
                {tAttendance('course')} {selectedCourse?.courseCode}
              </div>
              <div className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-400">{tDashboard('totalSessions')}:</span><span className="font-medium text-navy-700 dark:text-white">{subjectStats.totalSessions}</span></div>
                <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-400">{tDashboard('totalStudents')}:</span><span className="font-medium text-navy-700 dark:text-white">{subjectStats.totalStudents}</span></div>
                <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-400">{tAttendance('present')}:</span><span className="font-medium text-green-500">{subjectStats.present}</span></div>
                <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-400">{tAttendance('late')}:</span><span className="font-medium text-yellow-500">{subjectStats.late}</span></div>
                <div className="flex justify-between"><span className="text-gray-600 dark:text-gray-400">{tAttendance('absent')}:</span><span className="font-medium text-red-500">{subjectStats.absent}</span></div>
                <div className="mt-2 pt-2 border-t border-gray-200 dark:border-navy-700 flex justify-between">
                  <span className="font-medium text-gray-600 dark:text-gray-300">{tDashboard('attendanceRate')}:</span>
                  <span className="font-bold text-brand-500 text-lg">{subjectStats.rate}%</span>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
