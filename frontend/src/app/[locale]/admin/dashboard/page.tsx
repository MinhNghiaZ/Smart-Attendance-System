'use client';

import { useState, useEffect, useMemo } from 'react';
import { adminService } from '../services/adminService';
import type { Course, Student, ClassSession, AttendanceRecord } from '@/types/models';
import Card from '@/components/ui/card';
import {
  HiOutlineClipboardList,
  HiOutlineChartPie,
  HiOutlineExclamation,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineCheckCircle,
  HiOutlineClock,
  HiOutlineXCircle,
} from 'react-icons/hi';

export default function AdminAttendancePage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  
  // Data for the selected course
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  
  const [currentDayIndex, setCurrentDayIndex] = useState<number>(0);
  const [loading, setLoading] = useState(true);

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
    
    setLoading(true);
    Promise.all([
      adminService.getCourseSessions(selectedCourseId),
      adminService.getCourseStudents(selectedCourseId),
      import('@/services/mockDb').then(m => m.dbAttendanceRecords.filter(r => r.sessionId.startsWith(selectedCourseId)))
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
    
    return students.map(student => {
      const record = attendanceRecords.find(r => r.studentId === student.id && r.sessionId === activeSession.id);
      return {
        student,
        recordId: record?.id,
        status: record ? record.status : 'absent',
        time: record ? new Date(record.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '--:--',
        confidence: record ? '98.50%' : '0.00%'
      };
    }).sort((a, b) => a.student.name.localeCompare(b.student.name));
  }, [activeSession, students, attendanceRecords]);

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

    await adminService.updateAttendanceStatus(studentId, activeSession.id, newStatus);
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

  const absentMoreThan2Days = useMemo(() => {
    return students.map(s => {
      let absentCount = 0;
      let lateCount = 0;
      sessions.forEach(sess => {
        const r = attendanceRecords.find(rec => rec.studentId === s.id && rec.sessionId === sess.id);
        if (!r || r.status === 'absent') absentCount++;
        else if (r.status === 'late') lateCount++;
      });
      const equivalentAbsents = absentCount + Math.floor(lateCount / 2);
      return { student: s, days: equivalentAbsents, actualAbsent: absentCount, lateDays: lateCount };
    }).filter(s => s.days >= 3).sort((a, b) => b.days - a.days);
  }, [students, sessions, attendanceRecords]);

  if (loading && !courses.length) {
    return <div className="flex h-[60vh] items-center justify-center"><div className="animate-spin h-8 w-8 border-4 border-brand-500 border-t-transparent rounded-full"></div></div>;
  }

  const selectedCourse = courses.find(c => c.id === selectedCourseId);

  return (
    <div className="p-2">
      {/* Subject Filter */}
      <Card className="mb-5 p-4 w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <h3 className="text-base font-bold text-navy-700 dark:text-white whitespace-nowrap">Môn học:</h3>
          <div className="flex flex-wrap gap-2">
            {courses.map(c => (
              <button
                key={c.id}
                onClick={() => setSelectedCourseId(c.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-all ${
                  selectedCourseId === c.id 
                    ? 'bg-brand-500 text-white shadow-md' 
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-navy-700 dark:text-gray-300 dark:hover:bg-navy-600'
                }`}
              >
                {c.courseCode} — {c.name}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <Card className="p-4 h-full">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-4">
              <h3 className="text-base font-bold text-navy-700 dark:text-white flex items-center gap-2">
                <HiOutlineClipboardList className="h-5 w-5 text-brand-500" />
                Điểm danh – {selectedCourse?.name}
              </h3>
              {sessions.length > 0 && (
                <div className="flex items-center gap-2 rounded-lg bg-gray-50 dark:bg-navy-800 px-3 py-1.5 border border-gray-200 dark:border-navy-700">
                  <button
                    className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-navy-700 disabled:opacity-40 transition-colors"
                    onClick={() => setCurrentDayIndex(i => Math.min(sessions.length - 1, i + 1))}
                    disabled={currentDayIndex >= sessions.length - 1}
                  >
                    <HiOutlineChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-semibold text-brand-500 dark:text-brand-400 min-w-[100px] text-center text-sm">
                    {new Date(activeSession.date).toLocaleDateString('vi-VN')}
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

            {sessions.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-gray-400 dark:text-gray-500">
                Không có buổi học nào.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-navy-700">
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">#</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Sinh viên</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">MSSV</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">Giờ</th>
                      <th className="px-3 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400 text-center">Trạng thái</th>
                      <th className="px-3 py-3 text-center">
                        <HiOutlineCheckCircle className="h-5 w-5 text-green-500 mx-auto" title="Có mặt" />
                      </th>
                      <th className="px-3 py-3 text-center">
                        <HiOutlineClock className="h-5 w-5 text-yellow-500 mx-auto" title="Đi trễ" />
                      </th>
                      <th className="px-3 py-3 text-center">
                        <HiOutlineXCircle className="h-5 w-5 text-red-500 mx-auto" title="Vắng mặt" />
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
                            {r.status === 'present' ? 'Có mặt' : r.status === 'late' ? 'Đi trễ' : 'Vắng mặt'}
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
              Tổng quan
            </h3>
            <div className="rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 p-4">
              <div className="font-semibold text-brand-500 dark:text-brand-400 mb-3 border-b border-gray-200 dark:border-navy-700 pb-2 text-sm">
                Môn {selectedCourse?.courseCode}
              </div>
              <div className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Tổng sessions:</span><span className="font-medium text-navy-700 dark:text-white">{subjectStats.totalSessions}</span></div>
                <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Tổng sinh viên:</span><span className="font-medium text-navy-700 dark:text-white">{subjectStats.totalStudents}</span></div>
                <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Có mặt:</span><span className="font-medium text-green-500">{subjectStats.present}</span></div>
                <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Đi trễ:</span><span className="font-medium text-yellow-500">{subjectStats.late}</span></div>
                <div className="flex justify-between"><span className="text-gray-500 dark:text-gray-400">Vắng mặt:</span><span className="font-medium text-red-500">{subjectStats.absent}</span></div>
                <div className="mt-2 pt-2 border-t border-gray-200 dark:border-navy-700 flex justify-between">
                  <span className="font-medium text-gray-600 dark:text-gray-300">Tỷ lệ hiện diện:</span>
                  <span className="font-bold text-brand-500 text-lg">{subjectStats.rate}%</span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-5 flex-grow">
            <h3 className="text-base font-bold text-red-500 dark:text-red-400 mb-2 flex items-center gap-2">
              <HiOutlineExclamation className="h-5 w-5" />
              Vắng ≥ 3 ngày
            </h3>
            <div className="text-xs text-gray-500 dark:text-gray-400 mb-4 italic">
              * Quy đổi: 2 lần trễ = 1 lần vắng
            </div>
            {absentMoreThan2Days.length === 0 ? (
              <div className="text-center py-6 text-sm text-gray-400 dark:text-gray-500">
                Không có sinh viên nào rơi vào danh sách cảnh báo.
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {absentMoreThan2Days.map((s) => (
                  <li key={s.student.id} className="flex justify-between items-center p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50">
                    <span className="font-medium text-red-800 dark:text-red-300 text-sm">{s.student.name}</span>
                    <span className="font-bold text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/50 px-2 py-1 rounded-md text-xs">{s.days} ngày</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
