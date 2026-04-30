'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Card from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { adminService } from '../services/adminService';
import { HiOutlineSearch, HiOutlineX, HiOutlineKey, HiOutlineUserAdd, HiOutlineAcademicCap, HiOutlineMail } from 'react-icons/hi';
import type { Student } from '@/types/models';

export default function AdminStudentsPage() {
  const tStudents = useTranslations('students');
  const tCommon = useTranslations('common');
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newStudent, setNewStudent] = useState<Partial<Student>>({ name: '', studentId: '', email: '', major: '', className: '' });

  const loadData = () => {
    import('@/services/mockDb').then(module => {
      setStudents(module.dbStudents);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminService.createStudent(newStudent);
    setIsCreateModalOpen(false);
    setNewStudent({ name: '', studentId: '', email: '', major: '', className: '' });
    setLoading(true);
    loadData();
  };

  const handleResetPassword = async (studentId: string, name: string) => {
    if (confirm(tStudents('confirmResetPassword', { name }))) {
      const result = await adminService.resetStudentPassword(studentId);
      if (result.success) {
        alert(result.message);
      }
    }
  };

  const filteredStudents = students.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.studentId.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.className.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-2 pt-6">
      {/* Header */}
      <Card className="mb-5 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-navy-700 dark:text-white">
              {tStudents('title')}
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {tStudents('subtitle', { count: students.length })}
            </p>
          </div>
          <div className="flex gap-3">
            <div className="relative">
              <HiOutlineSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input 
                type="text"
                placeholder={tCommon('search')}
                className="w-56 rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white dark:placeholder-gray-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <button 
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-brand-600 hover:shadow-md active:scale-[0.98]"
            >
              <HiOutlineUserAdd className="h-4 w-4" /> {tStudents('addStudent')}
            </button>
          </div>
        </div>
      </Card>

      {/* Table */}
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
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tStudents('studentId')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tStudents('name')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tStudents('department')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tStudents('class')}</th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCommon('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((student) => (
                  <tr key={student.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/40">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-500">{student.studentId}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy-700 dark:text-white">{student.name}</div>
                      <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                        <HiOutlineMail className="h-3 w-3" /> {student.email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <HiOutlineAcademicCap className="h-4 w-4 text-brand-500" />
                        <span className="text-gray-700 dark:text-gray-300">{student.major}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="info">{student.className}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button 
                        onClick={() => handleResetPassword(student.id, student.name)}
                        className="flex items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 ml-auto text-xs font-medium text-orange-600 transition-colors hover:bg-orange-100 dark:bg-orange-900/20 dark:text-orange-400 dark:hover:bg-orange-900/40"
                        title="Reset mật khẩu"
                      >
                        <HiOutlineKey className="h-3.5 w-3.5" /> Reset PW
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-gray-400 dark:text-gray-500">
                      {tCommon('noData')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-navy-900/80 backdrop-blur-sm">
          <Card className="w-full max-w-md p-6 mx-4">
            <div className="flex justify-between items-center mb-6 border-b pb-3 border-gray-200 dark:border-navy-600">
              <h2 className="text-xl font-bold text-navy-700 dark:text-white">Thêm Sinh viên Mới</h2>
              <button onClick={() => setIsCreateModalOpen(false)} className="rounded-lg p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-navy-700 dark:hover:text-white">
                <HiOutlineX className="h-5 w-5" />
              </button>
            </div>
            
            <form onSubmit={handleCreateStudent} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mã Sinh viên</label>
                <input 
                  required
                  type="text" 
                  className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                  value={newStudent.studentId}
                  onChange={(e) => setNewStudent({...newStudent, studentId: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Họ và tên</label>
                <input 
                  required
                  type="text" 
                  className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                  value={newStudent.name}
                  onChange={(e) => setNewStudent({...newStudent, name: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                <input 
                  required
                  type="email" 
                  className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                  value={newStudent.email}
                  onChange={(e) => setNewStudent({...newStudent, email: e.target.value})}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ngành học</label>
                  <input 
                    required
                    type="text" 
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                    value={newStudent.major}
                    onChange={(e) => setNewStudent({...newStudent, major: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Lớp</label>
                  <input 
                    required
                    type="text" 
                    className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                    value={newStudent.className}
                    onChange={(e) => setNewStudent({...newStudent, className: e.target.value})}
                  />
                </div>
              </div>
              
              <div className="flex justify-end gap-3 pt-4">
                <button type="button" onClick={() => setIsCreateModalOpen(false)} className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-200 dark:bg-navy-700 dark:text-gray-300 dark:hover:bg-navy-600">
                  Hủy
                </button>
                <button type="submit" className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-600">
                  Tạo mới
                </button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
