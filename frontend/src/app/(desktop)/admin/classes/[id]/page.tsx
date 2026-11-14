'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { PiCaretLeft, PiPlus, PiUsers, PiTrash, PiCalendar, PiPencilSimple } from 'react-icons/pi';

import SessionsList from './_components/SessionsList';
import AttendanceTable from './_components/AttendanceTable';
import AttendanceReport from './_components/AttendanceReport';
import AddScheduleModal from './_components/AddScheduleModal';
import ManageSchedulesModal, { formatTime } from './_components/ManageSchedulesModal';
import EnrollStudentsModal from './_components/EnrollStudentsModal';
import EditClassSectionModal from './_components/EditClassSectionModal';
import ConfirmModal from '@/app/(desktop)/admin/_components/ConfirmModal';
import { useAttendanceOverride } from './_hooks';
import { useSessionAttendance } from '@/lib/api/hooks/attendance';
import { useTranslations } from 'next-intl';
import { useClassDetails, useClassSessions, useClassStudents, useDeleteClassSection } from '@/lib/api/hooks/classes';
import toast from 'react-hot-toast';

export default function ClassDetailPage() {
  const params = useParams();
  const router = useRouter();
  const classId = params.id as string;
  const t = useTranslations('Admin');
  const tClass = useTranslations('Admin.ClassDetails');

  const { data: detailsData, isLoading: isLoadingDetails } = useClassDetails(classId);
  const { data: sessionsData, isLoading: isLoadingSessions } = useClassSessions(classId);
  const { data: studentsData, isLoading: isLoadingStudents } = useClassStudents(classId);
  const deleteClassMutation = useDeleteClassSection();

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [isAddScheduleOpen, setIsAddScheduleOpen] = useState(false);
  const [isManageSchedulesOpen, setIsManageSchedulesOpen] = useState(false);
  const [isEnrollStudentsOpen, setIsEnrollStudentsOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const { pendingChanges, handleStatusChange } = useAttendanceOverride(selectedSessionId);
  const { data: attendanceData, isLoading: isLoadingAttendance } = useSessionAttendance(selectedSessionId || '');

  const details = detailsData;
  const rawSessions = sessionsData?.data || [];
  const schedules = details?.schedules || [];

  // Sort sessions chronologically ascending (Buổi 1 is earliest date)
  const sortedSessions = [...rawSessions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  // Set default session if not set (smart pick today's session or closest upcoming/past)
  useEffect(() => {
    if (sortedSessions.length > 0) {
      setSelectedSessionId((prev) => {
        if (prev && sortedSessions.some((s) => s.sessionId === prev)) {
          return prev;
        }
        const vnMs = Date.now() + 7 * 60 * 60 * 1000;
        const todayStr = new Date(vnMs).toISOString().slice(0, 10);

        // 1. Session today or ongoing
        const todaySession = sortedSessions.find((s) => s.date === todayStr);
        if (todaySession) return todaySession.sessionId;

        const ongoingSession = sortedSessions.find((s) => s.sessionStatus === 'ongoing');
        if (ongoingSession) return ongoingSession.sessionId;

        // 2. Closest past session (date < todayStr, sorted descending)
        const pastSessions = sortedSessions
          .filter((s) => s.date < todayStr)
          .sort((a, b) => b.date.localeCompare(a.date));
        if (pastSessions.length > 0) return pastSessions[0].sessionId;

        // 3. Closest upcoming session (date > todayStr, sorted ascending)
        const upcomingSessions = sortedSessions
          .filter((s) => s.date > todayStr)
          .sort((a, b) => a.date.localeCompare(b.date));
        if (upcomingSessions.length > 0) return upcomingSessions[0].sessionId;

        return sortedSessions[0].sessionId;
      });
    }
  }, [sortedSessions]);

  const handleDeleteClass = async () => {
    try {
      await deleteClassMutation.mutateAsync(classId);
      toast.success(t('deleteClassSuccess'));
      setIsDeleteOpen(false);
      router.push('/admin/classes');
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        tClass('deleteError')
      );
      setIsDeleteOpen(false);
    }
  };

  const isLoading = isLoadingDetails || isLoadingSessions || isLoadingStudents;

  if (isLoading) {
    return <div className="p-8 flex items-center justify-center text-text-muted">{tClass('loading')}</div>;
  }

  // Map API Session object to what SessionsList expects, syncing active session with live attendanceData
  const mappedSessions = sortedSessions.map((s) => {
    const isActive = s.sessionId === selectedSessionId && attendanceData?.summary;
    const summary = isActive ? attendanceData.summary : s.summary;
    return {
      sessionId: s.sessionId,
      date: s.date,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
      presentCount: summary.presentCount,
      lateCount: summary.lateCount,
      absentCount: summary.absentCount,
      totalStudents: summary.totalStudents,
    };
  });

  return (
    <div className="h-full flex flex-col gap-3">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 animate-fade-in-up">
        <div className="flex items-start sm:items-center gap-4">
          <Link href="/admin/classes" className="p-2 rounded-xl bg-surface-card border border-surface-border hover:bg-surface-card-hover text-text-muted hover:text-accent trans-color shrink-0 mt-1 sm:mt-0">
            <PiCaretLeft size={20} />
          </Link>
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="font-heading text-2xl sm:text-3xl font-bold text-text-primary tracking-tight">
                {t('classDetailTitle')} <span className="text-emerald-600 dark:text-emerald-400">{details?.subject?.code || classId}</span>
              </h1>
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-surface-card border border-surface-border text-text-muted">
                {details?.semester?.semesterName || tClass('semester')}
              </span>
              <button
                onClick={() => setIsEditOpen(true)}
                className="p-1.5 rounded-lg text-text-muted hover:text-accent hover:bg-surface-card-hover border border-transparent hover:border-surface-border trans-all"
                title={tClass('editClass')}
              >
                <PiPencilSimple size={18} />
              </button>
            </div>

            <p className="text-text-muted font-medium text-sm mt-1 flex items-center gap-2 flex-wrap">
              <span>{details?.subject?.name}</span>
              {details?.lecturer?.fullName && (
                <>
                  <span className="opacity-40">•</span>
                  <span>{tClass('lecturerPrefix')}: <strong className="text-text-primary">{details.lecturer.fullName}</strong></span>
                </>
              )}
            </p>

            {/* Schedule Badges */}
            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                {tClass('schedulesLabel')}:
              </span>
              {schedules.length === 0 ? (
                <button
                  onClick={() => setIsAddScheduleOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20 hover:bg-amber-500/20 trans-all cursor-pointer"
                >
                  <PiCalendar size={13} />
                  <span>{tClass('noSchedulesBadge')}</span>
                </button>
              ) : (
                schedules.map((sch: any) => {
                  const dayLabel = tClass(`day_${sch.dayOfWeek}` as any) || sch.dayOfWeek;
                  const timeLabel = `${formatTime(sch.startTime)} – ${formatTime(sch.endTime)}`;
                  return (
                    <button
                      key={sch.scheduleId}
                      onClick={() => setIsManageSchedulesOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20 hover:border-emerald-500/40 trans-all cursor-pointer shadow-xs"
                      title={tClass('manageSchedulesTooltip')}
                    >
                      <PiCalendar size={13} className="text-emerald-500" />
                      <span>{dayLabel}</span>
                      <span className="opacity-40">•</span>
                      <span className="font-mono">{timeLabel}</span>
                      <span className="opacity-40">•</span>
                      <span className="font-bold text-text-primary">{sch.roomCode}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex gap-2 flex-wrap sm:flex-nowrap">
          <button
            onClick={() => setIsAddScheduleOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-text-primary bg-surface-card border border-surface-border hover:bg-surface-card-hover trans-all"
          >
            <PiPlus size={18} />
            {t('addScheduleBtn')}
          </button>
          <button
            onClick={() => setIsEnrollStudentsOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-text-primary bg-surface-card border border-surface-border hover:bg-surface-card-hover trans-all"
          >
            <PiUsers size={18} />
            {t('enrollStudentsBtn')}
          </button>
          <button
            onClick={() => setIsDeleteOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-red-500 bg-red-500/10 border border-red-500/20 hover:bg-red-500 hover:text-white trans-all"
            title={t('deleteClass')}
          >
            <PiTrash size={18} />
            <span className="hidden md:inline">{t('deleteClass')}</span>
          </button>
        </div>
      </div>

      {/* Compact Controls Row */}
      <div className="flex flex-col xl:flex-row gap-4 shrink-0">
        <SessionsList
          sessions={mappedSessions}
          selectedSessionId={selectedSessionId}
          onSelectSession={setSelectedSessionId}
        />
        <div className="flex-1 min-w-0">
          <AttendanceReport
            sessions={mappedSessions}
            selectedSessionId={selectedSessionId}
            summary={attendanceData?.summary}
            records={attendanceData?.students || []}
            sessionValidations={attendanceData?.session?.validations}
            enrolledStudents={studentsData?.data || []}
            classInfo={{
              code: details?.subject?.code || classId,
              name: details?.subject?.name || '',
              semester: details?.semester?.semesterName || '',
              lecturer: details?.lecturer?.fullName || '',
            }}
          />
        </div>
      </div>

      {/* Table – HERO ELEMENT – fills remaining space */}
      <div className="flex-1 flex flex-col min-h-0">
        <AttendanceTable
          sessionId={attendanceData?.session?.sessionId || selectedSessionId || undefined}
          records={attendanceData?.students || []}
          sessionValidations={attendanceData?.session?.validations}
          pendingChanges={pendingChanges}
          isLoading={isLoadingAttendance}
          onStatusChange={handleStatusChange}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          totalStudents={details?.enrollmentCount || 0}
          sectionId={classId}
        />
      </div>

      <ManageSchedulesModal
        isOpen={isManageSchedulesOpen}
        onClose={() => setIsManageSchedulesOpen(false)}
        sectionId={classId}
        schedules={schedules}
        onOpenAddSchedule={() => setIsAddScheduleOpen(true)}
      />
      <AddScheduleModal
        isOpen={isAddScheduleOpen}
        onClose={() => setIsAddScheduleOpen(false)}
        classId={classId}
      />
      <EnrollStudentsModal
        isOpen={isEnrollStudentsOpen}
        onClose={() => setIsEnrollStudentsOpen(false)}
        classId={classId}
      />
      <EditClassSectionModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        sectionId={classId}
        currentLecturerId={details?.lecturer?.userId}
        currentLecturerName={details?.lecturer?.fullName}
      />
      <ConfirmModal
        isOpen={isDeleteOpen}
        title={t('deleteClassTitle')}
        message={t('deleteClassMessage')}
        type="delete"
        onConfirm={handleDeleteClass}
        onCancel={() => setIsDeleteOpen(false)}
      />
    </div>
  );
}
