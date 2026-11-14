"use client";
import { useState, useEffect } from 'react';
import {
  PiShieldCheckDuotone,
  PiUserFocusDuotone,
  PiMapPinDuotone,
  PiWifiHighDuotone,
  PiLockKeyDuotone,
  PiClockCountdownDuotone,
} from 'react-icons/pi';
import { useTranslations, useLocale } from 'next-intl';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { useUpdateSessionControls } from '@/lib/api/hooks/attendance';
import TimeWindowsModal from './TimeWindowsModal';

interface SessionControlsPanelProps {
  session: {
    sessionId: string;
    sessionStatus: string;
    validations: {
      networkValidationEnabled: boolean;
      gpsValidationEnabled: boolean;
      faceValidationEnabled: boolean;
    };
    timeWindows?: {
      earlyBufferMinutes: number;
      gracePeriodMinutes: number;
      maxLateMinutes: number;
    };
  };
}

export default function SessionControlsPanel({ session }: SessionControlsPanelProps) {
  const t = useTranslations('Lecturer.SessionControlsPanel');
  const locale = useLocale();
  const updateControls = useUpdateSessionControls();

  const [faceEnabled, setFaceEnabled] = useState(session.validations.faceValidationEnabled);
  const [gpsEnabled, setGpsEnabled] = useState(session.validations.gpsValidationEnabled);
  const [networkEnabled, setNetworkEnabled] = useState(session.validations.networkValidationEnabled);
  const [isTimeModalOpen, setIsTimeModalOpen] = useState(false);

  useEffect(() => {
    setFaceEnabled(session.validations.faceValidationEnabled);
    setGpsEnabled(session.validations.gpsValidationEnabled);
    setNetworkEnabled(session.validations.networkValidationEnabled);
  }, [
    session.sessionId,
    session.validations.faceValidationEnabled,
    session.validations.gpsValidationEnabled,
    session.validations.networkValidationEnabled,
  ]);

  const isEditable =
    session.sessionStatus === 'scheduled' || session.sessionStatus === 'ongoing';

  const handleToggle = (
    key: 'faceValidationEnabled' | 'gpsValidationEnabled' | 'networkValidationEnabled',
    currentVal: boolean,
    setLocal: (val: boolean) => void
  ) => {
    if (!isEditable || updateControls.isPending) return;

    const newVal = !currentVal;
    setLocal(newVal);

    updateControls.mutate(
      { sessionId: session.sessionId, data: { [key]: newVal } },
      {
        onError: () => {
          setLocal(currentVal);
          toast.error(t('updateError'));
        },
      }
    );
  };

  const controls = [
    {
      key: 'faceValidationEnabled' as const,
      label: t('faceRecognition'),
      desc: t('faceRecognitionDesc'),
      enabled: faceEnabled,
      setLocal: setFaceEnabled,
      icon: PiUserFocusDuotone,
      activeColor: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/35',
      dotColor: 'bg-blue-500',
    },
    {
      key: 'gpsValidationEnabled' as const,
      label: t('gpsGeofencing'),
      desc: t('gpsGeofencingDesc'),
      enabled: gpsEnabled,
      setLocal: setGpsEnabled,
      icon: PiMapPinDuotone,
      activeColor: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35',
      dotColor: 'bg-amber-500',
    },
    {
      key: 'networkValidationEnabled' as const,
      label: t('campusNetwork'),
      desc: t('campusNetworkDesc'),
      enabled: networkEnabled,
      setLocal: setNetworkEnabled,
      icon: PiWifiHighDuotone,
      activeColor: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35',
      dotColor: 'bg-emerald-500',
    },
  ];

  return (
    <div className="bg-surface-card rounded-xl border border-surface-border shadow-2xs px-2.5 py-1 flex items-center gap-1.5 shrink-0 h-9">
      <div
        className="flex items-center gap-1 pr-1"
        title={
          isEditable
            ? t('title')
            : locale === 'vi'
            ? 'Buổi học đã kết thúc — không thể thay đổi điều kiện'
            : 'Session finished — validation rules are locked'
        }
      >
        {isEditable ? (
          <PiShieldCheckDuotone className="text-blue-500 shrink-0" size={16} />
        ) : (
          <PiLockKeyDuotone className="text-text-muted shrink-0" size={15} />
        )}
        <span className="text-[11px] font-bold text-text-secondary whitespace-nowrap hidden 2xl:inline">
          {t('title')}:
        </span>
      </div>

      <div className="flex items-center gap-1">
        {controls.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              disabled={!isEditable || updateControls.isPending}
              onClick={() => handleToggle(item.key, item.enabled, item.setLocal)}
              title={`${item.label} — ${item.desc}`}
              className={clsx(
                'inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-all',
                item.enabled
                  ? item.activeColor
                  : 'bg-surface-input/70 text-text-muted border-surface-border',
                !isEditable || updateControls.isPending
                  ? 'opacity-75 cursor-not-allowed'
                  : 'cursor-pointer hover:scale-[1.02] active:scale-95'
              )}
            >
              <Icon size={14} className="shrink-0" />
              <span className="whitespace-nowrap">{item.label}</span>
              <span
                className={clsx(
                  'w-6 h-3.5 rounded-full p-0.5 flex items-center transition-colors ml-0.5',
                  item.enabled ? item.dotColor : 'bg-surface-border'
                )}
              >
                <span
                  className={clsx(
                    'w-2.5 h-2.5 rounded-full bg-white shadow-2xs transition-transform',
                    item.enabled ? 'translate-x-2.5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          );
        })}

        <div className="w-[1px] h-4 bg-surface-border mx-0.5" />

        <button
          type="button"
          disabled={!isEditable}
          onClick={() => setIsTimeModalOpen(true)}
          title={locale === 'vi' ? `Khung giờ điểm danh: Mở -${session.timeWindows?.earlyBufferMinutes ?? 10}p | Đúng giờ +${session.timeWindows?.gracePeriodMinutes ?? 15}p | Trễ tối đa +${session.timeWindows?.maxLateMinutes ?? 30}p` : `Check-in windows: Open -${session.timeWindows?.earlyBufferMinutes ?? 10}m | On-time +${session.timeWindows?.gracePeriodMinutes ?? 15}m | Max late +${session.timeWindows?.maxLateMinutes ?? 30}m`}
          className={clsx(
            'inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-all',
            'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/35',
            !isEditable
              ? 'opacity-75 cursor-not-allowed'
              : 'cursor-pointer hover:scale-[1.02] active:scale-95'
          )}
        >
          <PiClockCountdownDuotone size={14} className="shrink-0" />
          <span className="whitespace-nowrap">
            {`-${session.timeWindows?.earlyBufferMinutes ?? 10}m / +${session.timeWindows?.gracePeriodMinutes ?? 15}m / +${session.timeWindows?.maxLateMinutes ?? 30}m`}
          </span>
        </button>
      </div>

      <TimeWindowsModal
        isOpen={isTimeModalOpen}
        onClose={() => setIsTimeModalOpen(false)}
        sessionId={session.sessionId}
        initialWindows={session.timeWindows}
      />
    </div>
  );
}
