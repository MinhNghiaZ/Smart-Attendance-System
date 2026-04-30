'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { adminService } from '../../services/adminService';
import type { Student, ClassSession } from '@/types/models';
import Card from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { Link } from '@/i18n/routing';
import { MdArrowBack, MdClose, MdCheck, MdWarning } from 'react-icons/md';

export default function CourseDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [students, setStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [matrix, setMatrix] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(true);

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingCell, setEditingCell] = useState<{ studentId: string; studentName: string; sessionId: string; sessionDate: string; currentStatus?: string; mockConfidence: number } | null>(null);

  const getMockConfidence = (seed: string) => {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
    }
    return 85 + (hash % 15); // 85-99
  };

  // Update Data Helper
  const loadData = () => {
    Promise.all([
      adminService.getCourseStudents(id),
      adminService.getCourseSessions(id),
      adminService.getCourseAttendance(id)
    ]).then(([stData, ssData, mxData]) => {
      setStudents(stData);
      setSessions(ssData);
      setMatrix(mxData);
      setLoading(false);
    });
  };

  useEffect(() => {
    if (!id) return;
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleCellClick = (student: Student, session: ClassSession, currentStatus?: string) => {
    setEditingCell({
      studentId: student.id,
      studentName: student.name,
      sessionId: session.id,
      sessionDate: new Date(session.date).toLocaleDateString('vi-VN'),
      currentStatus,
      mockConfidence: currentStatus ? getMockConfidence(`${student.id}_${session.id}`) : 0
    });
    setIsEditModalOpen(true);
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!editingCell) return;
    await adminService.updateAttendanceStatus(editingCell.sessionId, editingCell.studentId, newStatus);
    setIsEditModalOpen(false);
    setLoading(true);
    loadData(); // Refresh data
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'present': return <Badge variant="success">P</Badge>;
      case 'absent': return <Badge variant="danger">A</Badge>;
      case 'late': return <Badge variant="warning">L</Badge>;
      default: return <span className="text-gray-300">-</span>;
    }
  };

  return (
    <div className="p-4">
      <div className="mb-6">
        <Link href="/admin/courses" className="flex items-center text-sm font-medium text-gray-600 hover:text-brand-500 dark:text-gray-400 dark:hover:text-white">
          <MdArrowBack className="mr-2 h-4 w-4" />
          Quay lại danh sách lớp
        </Link>
        <h1 className="mt-4 text-2xl font-bold text-navy-700 dark:text-white">
          Chi tiết Điểm danh Lớp học phần
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          ID Lớp: {id}
        </p>
      </div>

      {/* Cảnh báo vắng >= 3 buổi (hoặc > 20%) */}
      {!loading && students.length > 0 && (
        <Card className="w-full p-4 mb-6 border-l-4 border-l-red-500 bg-red-50 dark:bg-navy-800 dark:border-l-red-400">
          <div className="flex items-start">
            <MdWarning className="h-6 w-6 text-red-500 mr-3" />
            <div>
              <h3 className="text-lg font-bold text-red-700 dark:text-red-400 mb-2">Sinh viên vắng báo động (&gt; 20%)</h3>
              <div className="flex flex-wrap gap-2">
                {students.filter(student => {
                  const studentRecords = matrix[student.id] || {};
                  const totalSessions = sessions.length;
                  const absentCount = sessions.filter(s => studentRecords[s.id] === 'absent').length;
                  const absentPercent = totalSessions > 0 ? Math.round((absentCount / totalSessions) * 100) : 0;
                  return absentPercent > 20;
                }).map(student => (
                  <Badge key={student.id} variant="danger" className="px-3 py-1">
                    {student.name} ({student.studentId})
                  </Badge>
                ))}
                {students.filter(student => {
                  const studentRecords = matrix[student.id] || {};
                  const totalSessions = sessions.length;
                  const absentCount = sessions.filter(s => studentRecords[s.id] === 'absent').length;
                  const absentPercent = totalSessions > 0 ? Math.round((absentCount / totalSessions) * 100) : 0;
                  return absentPercent > 20;
                }).length === 0 && (
                  <span className="text-sm text-gray-600 dark:text-gray-400">Không có sinh viên nào.</span>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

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
                  <th className="px-4 py-3 sticky left-0 bg-gray-50 dark:bg-navy-800 z-10">Mã SV</th>
                  <th className="px-4 py-3 sticky left-[100px] bg-gray-50 dark:bg-navy-800 z-10">Họ và tên</th>
                  {sessions.map(session => (
                    <th key={session.id} className="px-4 py-3 text-center whitespace-nowrap">
                      {new Date(session.date).toLocaleDateString('vi-VN')}
                      <div className="text-[10px] text-gray-400 lowercase">{session.status}</div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-center">Tỷ lệ vắng</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const studentRecords = matrix[student.id] || {};
                  const totalSessions = sessions.length;
                  const absentCount = sessions.filter(s => studentRecords[s.id] === 'absent').length;
                  const absentPercent = totalSessions > 0 ? Math.round((absentCount / totalSessions) * 100) : 0;

                  return (
                    <tr
                      key={student.id}
                      className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/50"
                    >
                      <td className="px-4 py-3 font-bold text-navy-700 dark:text-white sticky left-0 bg-white dark:bg-navy-800 z-10">
                        {student.studentId}
                      </td>
                      <td className="px-4 py-3 font-medium text-navy-700 dark:text-white sticky left-[100px] bg-white dark:bg-navy-800 z-10">
                        {student.name}
                      </td>
                      
                      {sessions.map(session => (
                        <td 
                          key={session.id} 
                          className="px-4 py-3 text-center cursor-pointer hover:bg-brand-50 dark:hover:bg-navy-600 transition-colors"
                          onClick={() => handleCellClick(student, session, studentRecords[session.id])}
                          title="Bấm để xem lịch sử ảnh & sửa điểm danh"
                        >
                          {getStatusBadge(studentRecords[session.id])}
                        </td>
                      ))}

                      <td className="px-4 py-3 text-center">
                        <span className={`font-bold ${absentPercent > 20 ? 'text-red-500' : 'text-gray-600 dark:text-gray-400'}`}>
                          {absentPercent}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Edit & History Modal */}
      {isEditModalOpen && editingCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-navy-900/80 backdrop-blur-sm">
          <Card className="w-full max-w-lg p-6 mx-4">
            <div className="flex justify-between items-center mb-4 border-b pb-3 dark:border-navy-600">
              <h2 className="text-xl font-bold text-navy-700 dark:text-white">Chi tiết điểm danh</h2>
              <button onClick={() => setIsEditModalOpen(false)} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-white">
                <MdClose className="h-6 w-6" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Sinh viên</p>
                  <p className="font-semibold text-navy-700 dark:text-white">{editingCell.studentName}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Ngày học</p>
                  <p className="font-semibold text-navy-700 dark:text-white">{editingCell.sessionDate}</p>
                </div>
              </div>

              {/* Photo Evidence Section */}
              <div className="mt-6 p-4 rounded-xl border border-gray-200 dark:border-navy-600 bg-gray-50 dark:bg-navy-900">
                <h3 className="font-bold text-navy-700 dark:text-white mb-2 flex items-center">
                  <span className="mr-2">📸</span> Lịch sử ảnh Check-in
                </h3>
                {editingCell.currentStatus ? (
                  <div className="flex flex-col items-center">
                    {/* Mock Image Placeholder */}
                    <div className="w-48 h-48 bg-gray-300 dark:bg-navy-700 rounded-lg flex items-center justify-center overflow-hidden mb-3 border-2 border-brand-500 relative">
                      <div className="absolute inset-0 border-4 border-green-400 rounded-lg opacity-50 border-dashed animate-pulse"></div>
                      <span className="text-4xl">🧑‍🎓</span>
                    </div>
                    <Badge variant="success" className="px-3 py-1">
                      AI Confidence: {editingCell.mockConfidence}%
                    </Badge>
                  </div>
                ) : (
                  <div className="text-center py-6 text-gray-500 dark:text-gray-400">
                    Chưa có dữ liệu điểm danh
                  </div>
                )}
              </div>

              {/* Status Update Actions */}
              <div className="mt-6 pt-4 border-t dark:border-navy-600">
                <h3 className="font-bold text-navy-700 dark:text-white mb-3">Cập nhật trạng thái (Manual Override)</h3>
                <div className="flex gap-3">
                  <button 
                    onClick={() => handleStatusUpdate('present')}
                    className={`flex-1 py-2 px-4 rounded-xl flex items-center justify-center font-medium transition-all ${editingCell.currentStatus === 'present' ? 'bg-green-500 text-white shadow-md' : 'bg-gray-100 text-gray-700 hover:bg-green-100 dark:bg-navy-700 dark:text-gray-300 dark:hover:bg-green-500/20'}`}
                  >
                    Có mặt
                  </button>
                  <button 
                    onClick={() => handleStatusUpdate('late')}
                    className={`flex-1 py-2 px-4 rounded-xl flex items-center justify-center font-medium transition-all ${editingCell.currentStatus === 'late' ? 'bg-orange-500 text-white shadow-md' : 'bg-gray-100 text-gray-700 hover:bg-orange-100 dark:bg-navy-700 dark:text-gray-300 dark:hover:bg-orange-500/20'}`}
                  >
                    Đi trễ
                  </button>
                  <button 
                    onClick={() => handleStatusUpdate('absent')}
                    className={`flex-1 py-2 px-4 rounded-xl flex items-center justify-center font-medium transition-all ${editingCell.currentStatus === 'absent' ? 'bg-red-500 text-white shadow-md' : 'bg-gray-100 text-gray-700 hover:bg-red-100 dark:bg-navy-700 dark:text-gray-300 dark:hover:bg-red-500/20'}`}
                  >
                    Vắng
                  </button>
                </div>
              </div>

            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
