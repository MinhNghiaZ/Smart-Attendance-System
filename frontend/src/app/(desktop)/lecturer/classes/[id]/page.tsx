"use client";
import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { PiCaretLeft, PiFloppyDisk } from 'react-icons/pi';
import SessionsList from './_components/SessionsList';
import AttendanceTable from './_components/AttendanceTable';
import AttendanceReport from './_components/AttendanceReport';
import { useAttendance } from './_hooks';
import { MOCK_SESSIONS, MOCK_SESSION_STUDENTS, CLASS_INFO } from './_utils';
import { useLanguage } from '@/context/LanguageContext';

export default function LecturerClassDetailPage() {
  const params = useParams();
  const classId = params.id as string;
  const { attendance, handleStatusChange } = useAttendance();
  const { language } = useLanguage();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(MOCK_SESSIONS[0]?.sessionId || null);
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <div className="h-full flex flex-col gap-3">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 animate-fade-in-up">
        <div className="flex items-center gap-4">
          <Link href="/lecturer/classes" className="p-2 rounded-xl bg-surface-card border border-surface-border hover:bg-surface-card-hover text-text-muted hover:text-teal-600 trans-color">
            <PiCaretLeft size={20} />
          </Link>
          <div>
            <h1 className="font-heading text-3xl font-extrabold text-text-primary tracking-tight">
              {language === 'vi' ? 'Chi tiết lớp' : 'Class details'}: <span className="text-teal-600">{classId}</span>
            </h1>
            <p className="text-text-muted font-medium text-[15px] mt-1">
              {CLASS_INFO.name} • {CLASS_INFO.room} • {CLASS_INFO.schedule} • {CLASS_INFO.time}
            </p>
          </div>
        </div>
        <button className="flex items-center gap-2 text-white px-4 py-2.5 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"
                style={{ background: 'linear-gradient(135deg, #10b981, #059669)', boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)' }}>
          <PiFloppyDisk size={18} />
          {language === 'vi' ? 'Lưu thay đổi' : 'Save changes'}
        </button>
      </div>

      {/* Compact Controls Row */}
      <div className="flex flex-col xl:flex-row gap-4 shrink-0">
        <SessionsList
          sessions={MOCK_SESSIONS}
          selectedSessionId={selectedSessionId}
          onSelectSession={setSelectedSessionId}
        />
        <div className="flex-1 min-w-0">
          <AttendanceReport sessions={MOCK_SESSIONS} />
        </div>
      </div>

      {/* Table – HERO ELEMENT – fills remaining space */}
      <div className="flex-1 flex flex-col min-h-0">
        <AttendanceTable
          students={MOCK_SESSION_STUDENTS}
          attendance={attendance}
          onStatusChange={handleStatusChange}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          totalStudents={CLASS_INFO.enrollmentCount}
        />
      </div>
    </div>
  );
}
