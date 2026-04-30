'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Card from '@/components/ui/card';
import Badge from '@/components/ui/badge';
import { adminService } from '../services/adminService';
import { HiOutlineSearch, HiOutlineX, HiOutlineKey, HiOutlineUserAdd, HiOutlineAcademicCap } from 'react-icons/hi';
import type { Teacher } from '@/types/models';

type TeacherWithCourses = Teacher & { courseList: string[] };

export default function AdminTeachersPage() {
  const tTeachers = useTranslations('teachers');
  const tCommon = useTranslations('common');
  const [teachers, setTeachers] = useState<TeacherWithCourses[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTeacher, setNewTeacher] = useState<Partial<Teacher>>({ name: '', teacherId: '', email: '', department: '' });

  const loadData = () => {
    adminService.getTeachersWithCourses().then(data => {
      setTeachers(data);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminService.createTeacher(newTeacher);
    setIsCreateModalOpen(false);
    setNewTeacher({ name: '', teacherId: '', email: '', department: '' });
    setLoading(true);
    loadData();
  };

  const handleResetPassword = async (teacherId: string, name: string) => {
    if (confirm(tTeachers('confirmResetPassword', { name }))) {
      const result = await adminService.resetTeacherPassword(teacherId);
      if (result.success) {
        alert(result.message);
      }
    }
  };

  const filteredTeachers = teachers.filter(t => 
    t.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    t.teacherId.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.department.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-2 pt-6">
      {/* Header */}
      <Card className="mb-5 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-navy-700 dark:text-white">
              {tTeachers('title')}
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {tTeachers('subtitle', { count: teachers.length })}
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
              <HiOutlineUserAdd className="h-4 w-4" /> {tTeachers('addTeacher')}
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
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tTeachers('teacherId')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tTeachers('name')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tTeachers('department')}</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tTeachers('courses')}</th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tCommon('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredTeachers.map((teacher) => (
                  <tr key={teacher.id} className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-navy-700 dark:hover:bg-navy-700/40">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-brand-500">{teacher.teacherId}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy-700 dark:text-white">{teacher.name}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400">{teacher.email}</div>
                    </td>
                    <td className="px-4 py-3"><Badge variant="info">{teacher.department}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {teacher.courseList.length > 0 ? (
                          teacher.courseList.map((course, idx) => (
                            <span key={idx} className="flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-navy-900 dark:text-gray-400">
                              <HiOutlineAcademicCap className="h-3 w-3" /> {course}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-gray-400 italic">{tCommon('noData')}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button 
                        onClick={() => handleResetPassword(teacher.id, teacher.name)}
                        className="flex items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 ml-auto text-xs font-medium text-orange-600 transition-colors hover:bg-orange-100 dark:bg-orange-900/20 dark:text-orange-400 dark:hover:bg-orange-900/40"
                        title="Reset mật khẩu"
                      >
                        <HiOutlineKey className="h-3.5 w-3.5" /> Reset PW
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredTeachers.length === 0 && (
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
              <h2 className="text-xl font-bold text-navy-700 dark:text-white">Thêm Giảng viên Mới</h2>
              <button onClick={() => setIsCreateModalOpen(false)} className="rounded-lg p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-navy-700 dark:hover:text-white">
                <HiOutlineX className="h-5 w-5" />
              </button>
            </div>
            
            <form onSubmit={handleCreateTeacher} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mã Giảng viên</label>
                <input 
                  required
                  type="text" 
                  className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                  value={newTeacher.teacherId}
                  onChange={(e) => setNewTeacher({...newTeacher, teacherId: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Họ và tên</label>
                <input 
                  required
                  type="text" 
                  className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                  value={newTeacher.name}
                  onChange={(e) => setNewTeacher({...newTeacher, name: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                <input 
                  required
                  type="email" 
                  className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                  value={newTeacher.email}
                  onChange={(e) => setNewTeacher({...newTeacher, email: e.target.value})}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Khoa phụ trách</label>
                <input 
                  required
                  type="text" 
                  className="w-full rounded-lg border border-gray-200 px-4 py-2 text-sm outline-none transition-colors focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-600 dark:bg-navy-900 dark:text-white"
                  value={newTeacher.department}
                  onChange={(e) => setNewTeacher({...newTeacher, department: e.target.value})}
                />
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
