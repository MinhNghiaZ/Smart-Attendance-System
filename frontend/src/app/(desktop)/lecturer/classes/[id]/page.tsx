"use client";
import { useState, use, useEffect } from 'react';
import Link from 'next/link';
import { PiArrowLeft, PiExport, PiFileXls } from 'react-icons/pi';
import { useTranslations } from 'next-intl';

import SessionsList from './_components/SessionsList';
import AttendanceReport from './_components/AttendanceReport';
import AttendanceTable from './_components/AttendanceTable';
import SessionControlsPanel from './_components/SessionControlsPanel';
import ImportStudentsModal from '../../students/_components/ImportStudentsModal';

import { useClassDetails, useClassSessions } from '@/lib/api/hooks/classes';
import { useSessionAttendance, useBatchOverrideAttendance } from '@/lib/api/hooks/attendance';

export default function LecturerClassDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations('Lecturer');
  const unwrappedParams = use(params);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  
  const { data: classDetail, isLoading: isLoadingClass } = useClassDetails(unwrappedParams.id);
  const { data: sessionsData, isLoading: isLoadingSessions } = useClassSessions(unwrappedParams.id);
  
  const sessions = sessionsData?.data || [];
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (sessions.length > 0) {
      setSelectedSessionId((prev) => {
        if (prev && sessions.some((s) => s.sessionId === prev)) {
          return prev;
        }
        const vnMs = Date.now() + 7 * 60 * 60 * 1000;
        const todayStr = new Date(vnMs).toISOString().slice(0, 10);

        // 1. Session today or ongoing
        const todaySession = sessions.find((s) => s.date === todayStr);
        if (todaySession) return todaySession.sessionId;

        const ongoingSession = sessions.find((s) => s.sessionStatus === 'ongoing');
        if (ongoingSession) return ongoingSession.sessionId;

        // 2. Closest past session (date < todayStr, sorted descending)
        const pastSessions = sessions
          .filter((s) => s.date < todayStr)
          .sort((a, b) => b.date.localeCompare(a.date));
        if (pastSessions.length > 0) return pastSessions[0].sessionId;

        // 3. Closest upcoming session (date > todayStr, sorted ascending)
        const upcomingSessions = sessions
          .filter((s) => s.date > todayStr)
          .sort((a, b) => a.date.localeCompare(b.date));
        if (upcomingSessions.length > 0) return upcomingSessions[0].sessionId;

        return sessions[0].sessionId;
      });
    }
  }, [sessions]);

  const { data: attendanceData, isLoading: isLoadingAttendance } = useSessionAttendance(selectedSessionId);
  const batchOverride = useBatchOverrideAttendance();

  const [searchQuery, setSearchQuery] = useState('');

  const handleStatusChange = (studentId: string, status: 'present' | 'late' | 'absent' | 'excused') => {
    if (!selectedSessionId) return;
    batchOverride.mutate({
      sessionId: selectedSessionId,
      records: [{
        studentId,
        status,
        reason: 'Giảng viên cập nhật điểm danh thủ công tại lớp'
      }]
    });
  };

  const handleExport = () => {
    // Logic xuất Excel
  };

  if (isLoadingClass || isLoadingSessions) {
    return <div className="flex justify-center py-20"><div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full"></div></div>;
  }

  if (!classDetail) {
    return <div className="text-center py-20 text-text-muted">{t('ClassDetailPage.notFound')}</div>;
  }

  const activeSession = attendanceData?.session;

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto w-full h-[calc(100vh-6rem)] flex flex-col">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div className="flex items-center gap-4">
          <Link href="/lecturer/classes" className="p-2 rounded-xl bg-surface-card border border-surface-border hover:bg-surface-card-hover text-text-muted hover:text-amber-600 trans-color">
            <PiArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-2xl font-heading font-extrabold text-text-primary tracking-tight flex items-center gap-2">
              {classDetail.subject.code} - {classDetail.subject.name}
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-500 border border-amber-200 dark:border-amber-500/20">
                {classDetail.semester.semesterName}
              </span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsImportModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-surface-card border border-surface-border rounded-xl text-sm font-semibold hover:bg-surface-card-hover text-text-primary trans-all hover:text-amber-600 hover:border-amber-500/30"
          >
            <PiFileXls size={18} className="text-emerald-600" />
            {t('ImportStudentsModal.title')}
          </button>
          <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-surface-card border border-surface-border rounded-xl text-sm font-semibold hover:bg-surface-card-hover text-text-secondary trans-all hover:text-amber-600 hover:border-amber-500/30">
            <PiExport size={18} />
            {t('lecturerDashboardExport')}
          </button>
        </div>
      </div>

      <div className="flex gap-6 flex-1 min-h-0">
        <div className="w-80 flex flex-col gap-4 shrink-0 h-full overflow-y-auto custom-scrollbar pr-1 pb-4">
          <SessionsList
            sessions={sessions}
            selectedSessionId={selectedSessionId}
            onSelectSession={setSelectedSessionId}
          />
          {activeSession && <SessionControlsPanel session={activeSession} />}
          {attendanceData?.summary && <AttendanceReport summary={attendanceData.summary} />}
        </div>

        {isLoadingAttendance ? (
          <div className="flex-1 flex justify-center items-center bg-surface-card rounded-2xl border border-surface-border">
            <div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full"></div>
          </div>
        ) : attendanceData ? (
          <AttendanceTable
            sessionId={selectedSessionId!}
            students={attendanceData.students}
            onStatusChange={handleStatusChange}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            totalStudents={attendanceData.summary.totalStudents}
          />
        ) : (
          <div className="flex-1 bg-surface-card rounded-2xl border border-surface-border flex items-center justify-center text-text-muted font-medium">
            {t('ClassDetailPage.selectSession')}
          </div>
        )}
      </div>

      <ImportStudentsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        classes={[
          {
            sectionId: classDetail.sectionId,
            label: `${classDetail.subject.code} - ${classDetail.subject.name}`,
          },
        ]}
        defaultSectionId={classDetail.sectionId}
      />
    </div>
  );
}
