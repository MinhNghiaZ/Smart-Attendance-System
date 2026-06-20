"use client";
import { useState } from 'react';
import { PiMagnifyingGlass, PiPlus, PiCaretDown } from 'react-icons/pi';
import StudentsTable from './_components/StudentsTable';
import StudentDetailPanel from './_components/StudentDetailPanel';
import CreateStudentModal from './_components/CreateStudentModal';
import { LECTURER_STUDENTS, CLASS_OPTIONS } from './_utils';
import { useStudentPanel, useCreateModal } from './_hooks';
import { useLanguage } from '@/context/LanguageContext';

export default function LecturerStudentsPage() {
  const { language } = useLanguage();
  const { selectedStudent, isPanelOpen, openPanel, closePanel } = useStudentPanel();
  const { isModalOpen, openModal, closeModal } = useCreateModal();
  const [selectedClass, setSelectedClass] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredStudents = LECTURER_STUDENTS.filter((s) => {
    const matchesClass = selectedClass === 'all' || s.classId === selectedClass;
    const q = searchQuery.toLowerCase();
    const matchesSearch = !q || s.name.toLowerCase().includes(q) || s.mssv.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
    return matchesClass && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in-up">
        <div>
          <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">
            {language === 'vi' ? 'Quản lý Sinh viên' : 'Student Management'}
          </h1>
          <p className="text-text-muted text-sm mt-1">
            {language === 'vi' ? 'Xem và quản lý sinh viên trong các lớp phụ trách' : 'View and manage students in your assigned classes'}
          </p>
        </div>
        <button
          onClick={openModal}
          className="flex items-center gap-2 text-white px-5 py-2.5 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg"
          style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)', boxShadow: '0 4px 15px rgba(13, 148, 136, 0.3)' }}
        >
          <PiPlus size={16} />
          {language === 'vi' ? 'Tạo tài khoản SV' : 'Create Student'}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 animate-fade-in-up">
        {/* Class Dropdown */}
        <div className="relative">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="appearance-none bg-surface-card border border-surface-border rounded-2xl px-4 py-2.5 pr-10 text-sm font-medium text-text-primary cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500/20 trans-all min-w-[220px]"
          >
            {CLASS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {language === 'vi' ? opt.label : opt.labelEn}
              </option>
            ))}
          </select>
          <PiCaretDown size={14} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
        </div>

        {/* Search */}
        <div className="flex items-center bg-surface-card rounded-2xl px-4 py-2 border border-surface-border trans-all focus-within:border-teal-500 flex-1 min-w-[200px] max-w-md">
          <PiMagnifyingGlass className="text-text-muted mr-2 flex-shrink-0" size={18} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === 'vi' ? 'Tìm MSSV, tên, email...' : 'Search ID, name, email...'}
            className="bg-transparent border-none outline-none text-sm text-text-primary w-full"
          />
        </div>

        {/* Count */}
        <div className="flex items-center px-4 py-2 rounded-2xl bg-teal-500/10 border border-teal-500/20">
          <span className="text-sm font-semibold text-teal-700">
            {filteredStudents.length} {language === 'vi' ? 'sinh viên' : 'students'}
          </span>
        </div>
      </div>

      {/* Table */}
      <StudentsTable students={filteredStudents} onEditStudent={openPanel} />

      {/* Detail Panel */}
      <StudentDetailPanel student={selectedStudent} isOpen={isPanelOpen} onClose={closePanel} />

      {/* Create Modal */}
      <CreateStudentModal isOpen={isModalOpen} onClose={closeModal} />
    </div>
  );
}
