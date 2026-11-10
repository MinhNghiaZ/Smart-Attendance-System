'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  PiBookOpen, 
  PiUsers, 
  PiCalendarBlank, 
  PiCheckCircle, 
  PiArrowRight, 
  PiArrowLeft, 
  PiSparkle 
} from 'react-icons/pi';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';

import Step1Subject from './_components/Step1Subject';
import Step2ClassInfo from './_components/Step2ClassInfo';
import Step3Schedule from './_components/Step3Schedule';
import Step4Review from './_components/Step4Review';
import SuccessModal from '@/app/(desktop)/admin/_components/SuccessModal';

export default function SetupClassPage() {
  const t = useTranslations('Admin');
  const router = useRouter();
  
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccessOpen, setIsSuccessOpen] = useState(false);
  const [createdSectionId, setCreatedSectionId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    subjectId: '',
    isNewSubject: false,
    newSubjectCode: '',
    newSubjectName: '',
    newSubjectCredit: 3,
    semesterId: '',
    lecturerId: '',
    schedules: [
      {
        id: '1',
        roomId: '',
        dayOfWeek: 'Monday',
        startTime: '08:00',
        endTime: '11:00',
        startDate: '',
        endDate: '',
      },
    ],
  });

  const STEPS = [
    { id: 1, title: t('qsStep1'), icon: PiBookOpen },
    { id: 2, title: t('qsStep2'), icon: PiUsers },
    { id: 3, title: t('qsStep3'), icon: PiCalendarBlank },
    { id: 4, title: t('qsStep4'), icon: PiCheckCircle },
  ];

  const handleNext = () => setStep(s => Math.min(s + 1, 4));
  const handlePrev = () => setStep(s => Math.max(s - 1, 1));

  const handleFinish = async () => {
    setIsSubmitting(true);
    try {
      const { apiClient } = await import('@/lib/api-client');
      let finalSubjectId = formData.subjectId;

      if (formData.isNewSubject) {
        const subRes = await apiClient.post<{ subjectId: string }>('/subjects', {
          code: formData.newSubjectCode,
          name: formData.newSubjectName,
          credit: formData.newSubjectCredit,
        });
        finalSubjectId = subRes.data.subjectId;
      }

      const secRes = await apiClient.post<{ sectionId: string }>('/class-sections', {
        subjectId: finalSubjectId,
        semesterId: formData.semesterId,
        lecturerId: formData.lecturerId,
      });
      const sectionId = secRes.data.sectionId;
      setCreatedSectionId(sectionId);

      const validSchedules = formData.schedules.filter(s => s.roomId);
      if (validSchedules.length === 0) {
        toast.error(t('qsNoScheduleError'));
        setIsSubmitting(false);
        return;
      }

      // Fetch semester date bounds for recurring schedules
      const semRes = await apiClient.get<{ semesterStartDate: string; semesterEndDate: string }>(`/semesters/${formData.semesterId}`);
      const startDate = semRes.data.semesterStartDate?.split('T')[0];
      const endDate = semRes.data.semesterEndDate?.split('T')[0];

      for (const sched of validSchedules) {
        const schedRes = await apiClient.post<{ scheduleId: string }>('/section-schedules', {
          sectionId,
          roomId: sched.roomId,
          dayOfWeek: sched.dayOfWeek,
          startTime: sched.startTime || '08:00',
          endTime: sched.endTime || '11:00',
          startDate: sched.startDate || startDate,
          endDate: sched.endDate || endDate,
        });
        const scheduleId = schedRes.data.scheduleId;
        await apiClient.post(`/section-schedules/${scheduleId}/generate-sessions`);
      }

      setIsSuccessOpen(true);
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('qsErrorAlert')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateForm = (data: Partial<typeof formData>) => {
    setFormData(prev => ({ ...prev, ...data }));
  };

  return (
    // Root: full height, no scroll ever
    <div className="h-full flex flex-col overflow-hidden">

      {/* ── Top bar: title + centered tabs + top-right stepper ───────── */}
      <div className="shrink-0 flex items-center justify-between gap-4 pb-4 border-b border-surface-border">
        {/* Left: Title & Subtitle */}
        <div className="flex-1 min-w-0">
          <h1 className="font-heading text-3xl font-bold text-text-primary tracking-tight">{t('adminClassesTitle')}</h1>
          <p className="text-text-muted text-sm mt-1">{t('adminClassesSubtitle')}</p>
        </div>

        {/* Center: Tabs */}
        <div className="flex gap-1.5 p-1 bg-surface-input rounded-xl border border-surface-border/50 shrink-0">
          <Link
            href="/admin/classes"
            className="px-5 py-1.5 rounded-lg font-semibold text-sm trans-all text-text-muted hover:text-text-primary"
          >
            {t('classListTab')}
          </Link>
          <Link
            href="/admin/setup-class"
            className="px-5 py-1.5 rounded-lg font-bold text-sm trans-all bg-accent text-white shadow-sm"
          >
            {t('quickSetupTab')}
          </Link>
        </div>

        {/* Right: Stepper Progress */}
        <div className="flex-1 flex justify-end">
          <div className="flex items-center gap-1 bg-surface-input/80 p-1.5 rounded-xl border border-surface-border/50 shadow-inner">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const isActive = step === s.id;
              const isDone = step > s.id;
              return (
                <div key={s.id} className="flex items-center">
                  <div
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg trans-all
                      ${isActive
                        ? 'bg-accent text-white font-bold shadow-sm'
                        : isDone
                          ? 'text-emerald-500 font-semibold'
                          : 'text-text-muted font-medium'}`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center text-xs
                        ${isActive
                          ? 'bg-white/20 text-white'
                          : isDone
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-surface-card text-text-muted border border-surface-border'}`}
                    >
                      {isDone ? <PiCheckCircle size={13} /> : <Icon size={12} />}
                    </div>
                    <span className="text-xs whitespace-nowrap">
                      {s.title}
                    </span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div
                      className={`w-3 h-0.5 mx-1 rounded-full ${isDone ? 'bg-emerald-500' : 'bg-surface-border'}`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Card: content + footer — full height dedicated to form ── */}
      <div className="flex-1 flex flex-col min-h-0 mt-4 bg-surface-card border border-surface-border rounded-2xl overflow-hidden shadow-sm">

        {/* Content — fills remaining space, NO OVERFLOW SCROLL */}
        <div className="flex-1 min-h-0 px-8 py-6 flex flex-col justify-start">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="w-full"
            >
              {step === 1 && <Step1Subject data={formData} update={updateForm} />}
              {step === 2 && <Step2ClassInfo data={formData} update={updateForm} />}
              {step === 3 && <Step3Schedule data={formData} update={updateForm} />}
              {step === 4 && <Step4Review data={formData} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer — fixed height */}
        <div className="shrink-0 px-8 py-4 border-t border-surface-border/60 flex items-center justify-between bg-surface-card">
          <button
            onClick={step === 1 ? () => router.push('/admin/classes') : handlePrev}
            className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-text-secondary hover:bg-surface-input trans-all"
          >
            {step === 1 ? t('cancel') : <><PiArrowLeft size={16} /> {t('qsBtnBack')}</>}
          </button>

          <div className="flex items-center gap-3">
            <span className="text-xs text-text-muted">{t('qsStepIndicator', { current: step, total: STEPS.length })}</span>
            <button
              onClick={step === STEPS.length ? handleFinish : handleNext}
              className="flex items-center gap-2 px-6 py-2 rounded-xl text-sm font-semibold text-white bg-accent hover:bg-accent-hover shadow-lg hover:shadow-accent/25 trans-all active:scale-95 disabled:opacity-50"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
              ) : step === STEPS.length ? (
                t('qsBtnStart')
              ) : (
                <>{t('qsBtnNext')} <PiArrowRight size={16} /></>
              )}
            </button>
          </div>
        </div>
      </div>

      <SuccessModal
        isOpen={isSuccessOpen}
        title={t('qsSuccessModalTitle')}
        message={t('qsSuccessModalDesc')}
        buttonText={t('qsSuccessModalBtn')}
        onConfirm={() => router.push(createdSectionId ? `/admin/classes/${createdSectionId}` : '/admin/classes')}
      />
    </div>
  );
}
