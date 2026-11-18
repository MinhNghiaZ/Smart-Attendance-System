'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { PiXBold } from 'react-icons/pi';

function Photo({ label, src, unavailable }: { label: string; src: string; unavailable: string }) {
  const [failed, setFailed] = useState(false);
  return <figure className="min-w-0">
    <figcaption className="mb-2 text-sm font-semibold">{label}</figcaption>
    <div className="aspect-square overflow-hidden rounded-xl border border-surface-border bg-surface-input flex items-center justify-center">
      {failed ? <span className="text-sm text-text-secondary">{unavailable}</span> :
        <img src={src} alt={label} crossOrigin="use-credentials" className="h-full w-full object-contain" onError={() => setFailed(true)} />}
    </div>
  </figure>;
}

interface Props {
  studentId: string;
  attendanceId: string;
  name: string;
  score?: number | null;
  onClose: () => void;
}

export default function FaceComparison({ studentId, attendanceId, name, score, onClose }: Props) {
  const t = useTranslations('Admin.AttendanceTable');
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const api = process.env.NEXT_PUBLIC_API_URL || '/api';
  const percent = typeof score === 'number' && score >= 0 && score <= 1 ? Math.round(score * 100) : null;
  return <dialog ref={ref} aria-label={t('compareFaces')} onCancel={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="fixed inset-0 m-auto w-[min(42rem,94vw)] max-h-[90vh] overflow-auto rounded-2xl bg-surface-card text-text-primary shadow-2xl backdrop:bg-black/60 text-left whitespace-normal">
    <div className="p-5 sm:p-6">
      <header className="flex items-start justify-between gap-4 mb-5">
        <div><h2 className="text-xl font-bold">{t('compareFaces')}</h2><p className="text-sm text-text-secondary">{name}</p></div>
        <button type="button" aria-label={t('closeComparison')} onClick={onClose} className="cursor-pointer rounded-md p-2 hover:bg-surface-input"><PiXBold size={18} /></button>
      </header>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Photo key={studentId} label={t('faceReviewOriginalPhoto')} src={api + '/biometrics/image/' + encodeURIComponent(studentId)} unavailable={t('faceReviewImageError')} />
        <Photo key={attendanceId} label={t('checkinPhoto')} src={api + '/attendance/' + encodeURIComponent(attendanceId) + '/image'} unavailable={t('faceReviewImageError')} />
      </div>
      <section className="mt-5 border-t border-surface-border pt-4">
        <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{t('mismatchResult')}</h3>
          <span className="rounded-md bg-red-500/10 px-2 py-1 text-sm font-bold text-red-600">{percent === null ? t('noSimilarity') : t('similarityLabel') + ' ' + percent + '%'}</span></div>
      </section>
    </div>
  </dialog>;
}
