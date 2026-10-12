"use client";
import { useState, useEffect } from 'react';
import { PiShieldCheckDuotone } from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import { useUpdateSessionControls } from '@/lib/api/hooks/attendance';

interface SessionControlsPanelProps {
  session: {
    sessionId: string;
    sessionStatus: string;
    validations: {
      networkValidationEnabled: boolean;
      gpsValidationEnabled: boolean;
      faceValidationEnabled: boolean;
    };
  };
}

export default function SessionControlsPanel({ session }: SessionControlsPanelProps) {
  const t = useTranslations('Lecturer.SessionControlsPanel');
  const updateControls = useUpdateSessionControls();
  
  // Local state for optimistic UI updates
  const [faceEnabled, setFaceEnabled] = useState(session.validations.faceValidationEnabled);
  const [gpsEnabled, setGpsEnabled] = useState(session.validations.gpsValidationEnabled);
  const [networkEnabled, setNetworkEnabled] = useState(session.validations.networkValidationEnabled);

  // Sync state if session changes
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

  const isEditable = session.sessionStatus === 'scheduled' || session.sessionStatus === 'ongoing';

  const handleToggle = (
    key: 'faceValidationEnabled' | 'gpsValidationEnabled' | 'networkValidationEnabled',
    currentVal: boolean,
    setLocal: (val: boolean) => void
  ) => {
    if (!isEditable) return;
    
    const newVal = !currentVal;
    setLocal(newVal); // Optimistic

    updateControls.mutate(
      { sessionId: session.sessionId, data: { [key]: newVal } },
      {
        onError: () => {
          setLocal(currentVal); // Rollback
          toast.error(t('updateError'));
        }
      }
    );
  };

  return (
    <div className={`bg-surface-card rounded-2xl border-2 border-surface-border shadow-sm p-4 animate-fade-in-up stagger-2 ${!isEditable ? 'opacity-70 grayscale-[20%]' : ''}`}>
      <h2 className="font-heading text-lg font-extrabold text-text-primary mb-4 flex items-center gap-2 px-1">
        <PiShieldCheckDuotone className={isEditable ? "text-blue-500" : "text-text-muted"} size={22} />
        {t('title')}
      </h2>

      <div className="flex flex-col gap-3">
        {/* Face Recognition */}
        <div className="flex items-center justify-between p-3 rounded-xl border border-surface-border bg-surface-input/50">
          <div>
            <p className="text-sm font-bold text-text-primary">{t('faceRecognition')}</p>
            <p className="text-[11px] text-text-muted font-medium">{t('faceRecognitionDesc')}</p>
          </div>
          <button
            disabled={!isEditable || updateControls.isPending}
            onClick={() => handleToggle('faceValidationEnabled', faceEnabled, setFaceEnabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${faceEnabled ? 'bg-blue-500' : 'bg-surface-border'} ${(!isEditable || updateControls.isPending) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
          >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${faceEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>

        {/* GPS */}
        <div className="flex items-center justify-between p-3 rounded-xl border border-surface-border bg-surface-input/50">
          <div>
            <p className="text-sm font-bold text-text-primary">{t('gpsGeofencing')}</p>
            <p className="text-[11px] text-text-muted font-medium">{t('gpsGeofencingDesc')}</p>
          </div>
          <button
            disabled={!isEditable || updateControls.isPending}
            onClick={() => handleToggle('gpsValidationEnabled', gpsEnabled, setGpsEnabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${gpsEnabled ? 'bg-amber-500' : 'bg-surface-border'} ${(!isEditable || updateControls.isPending) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
          >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${gpsEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>

        {/* Network */}
        <div className="flex items-center justify-between p-3 rounded-xl border border-surface-border bg-surface-input/50">
          <div>
            <p className="text-sm font-bold text-text-primary">{t('campusNetwork')}</p>
            <p className="text-[11px] text-text-muted font-medium">{t('campusNetworkDesc')}</p>
          </div>
          <button
            disabled={!isEditable || updateControls.isPending}
            onClick={() => handleToggle('networkValidationEnabled', networkEnabled, setNetworkEnabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${networkEnabled ? 'bg-emerald-500' : 'bg-surface-border'} ${(!isEditable || updateControls.isPending) ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
          >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${networkEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
          </button>
        </div>
      </div>
    </div>
  );
}
