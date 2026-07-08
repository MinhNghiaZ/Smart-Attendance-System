"use client";
import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { PiCaretLeft, PiMagnifyingGlass, PiFloppyDisk } from 'react-icons/pi';

import SessionsList from './_components/SessionsList';
import AttendanceTable from './_components/AttendanceTable';
import AttendanceReport from './_components/AttendanceReport';
import { useAttendance } from './_hooks';
import { MOCK_SESSIONS, MOCK_SESSION_STUDENTS, CLASS_INFO } from './_utils';
import { useLanguage } from '@/context/LanguageContext';

export default function ClassDetailPage() {
  const params = useParams();
  const classId = params.id as string;
  const { attendance, handleStatusChange } = useAttendance();
  const { t, language } = useLanguage();
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(MOCK_SESSIONS[0]?.sessionId || null);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade-in-up">
        <div className="flex items-center gap-4">
          <Link href="/admin/classes" className="p-2 rounded-xl bg-surface-card border border-surface-border hover:bg-surface-card-hover text-text-muted hover:text-accent trans-color">
            <PiCaretLeft size={20} />
          </Link>
          <div>
            <h1 className="font-heading text-2xl font-bold text-text-primary tracking-tight">
              {t("classDetailTitle")} <span className="text-accent">{classId}</span>
            </h1>
            <p className="text-text-muted text-sm mt-1">
              {CLASS_INFO.name} • {CLASS_INFO.room} • {CLASS_INFO.schedule} • {CLASS_INFO.time}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <div className="flex items-center bg-surface-card rounded-2xl px-4 py-2 border border-surface-border trans-all focus-within:border-accent hidden lg:flex">
            <PiMagnifyingGlass className="text-text-muted mr-2" size={18} />
            <input type="text" placeholder={t("searchStudentPlaceholder")}
              className="bg-transparent border-none outline-none text-sm text-text-primary w-40" />
          </div>
          <button className="flex items-center gap-2 text-white px-4 py-2 rounded-2xl text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"
                  style={{ background: 'linear-gradient(135deg, #10b981, #059669)', boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)' }}>
            <PiFloppyDisk size={18} />
            {t("saveChanges")}
          </button>
        </div>
      </div>

      {/* Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Sessions List */}
        <div className="lg:col-span-4 space-y-6">
          <SessionsList
            sessions={MOCK_SESSIONS}
            selectedSessionId={selectedSessionId}
            onSelectSession={setSelectedSessionId}
          />
          <AttendanceReport sessions={MOCK_SESSIONS} />
        </div>

        {/* Right: Attendance Table */}
        <div className="lg:col-span-8">
          <AttendanceTable
            students={MOCK_SESSION_STUDENTS}
            attendance={attendance}
            onStatusChange={handleStatusChange}
          />
        </div>
      </div>
    </div>
  );
}
