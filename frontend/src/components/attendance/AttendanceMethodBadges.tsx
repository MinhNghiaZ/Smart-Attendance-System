'use client';

import { useState } from 'react';
import FaceComparison from './FaceComparison';
import clsx from 'clsx';
import type { IconType } from 'react-icons';
import {
  PiCameraSlash,
  PiCheckCircleBold,
  PiChecksBold,
  PiClockCountdown,
  PiFaceMask,
  PiImageDuotone,
  PiLockKey,
  PiMapPin,
  PiShieldWarning,
  PiUserFocus,
  PiUserPlus,
  PiUsersThree,
  PiWarningCircle,
  PiWifiSlash,
} from 'react-icons/pi';
import { useTranslations } from 'next-intl';
import type {
  SessionInfo,
  StudentAttendanceRecord,
  VerificationLayerOutcome,
  VerificationSummary,
} from '@/lib/api/hooks/attendance';
import {
  computeAttendanceMethodBadges,
  FACE_NOTE_BADGE_KEYS,
  type AttendanceNoteBadgeModel,
  type BadgeIconKey,
  type BadgeTone,
} from './attendanceBadges';

interface AttendanceMethodBadgesProps {
  record: StudentAttendanceRecord;
  sessionValidations?: SessionInfo['validations'];
  compact?: boolean;
  compareMismatch?: boolean;
  selfCheckinTone?: 'teal' | 'amber';
  onPhotoClick?: (attendanceId: string) => void;
  photoButtonLabel?: string;
  onFaceReviewClick?: (record: StudentAttendanceRecord) => void;
}

const ICON_MAP: Record<BadgeIconKey, IconType> = {
  checks: PiChecksBold,
  check_circle: PiCheckCircleBold,
  user_focus: PiUserFocus,
  user_plus: PiUserPlus,
  clock: PiClockCountdown,
  mask: PiFaceMask,
  map_pin: PiMapPin,
  wifi_slash: PiWifiSlash,
  shield_warning: PiShieldWarning,
  warning: PiWarningCircle,
  users_three: PiUsersThree,
  camera_slash: PiCameraSlash,
  lock: PiLockKey,
};

const TONE_CLASS_MAP: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
  orange: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/25',
  red: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25',
  purple: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25',
  sky: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/25',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
  slate: 'bg-surface-input text-text-muted border-surface-border',
};

const OUTCOME_LABEL_KEY: Record<VerificationLayerOutcome, string> = {
  passed: 'layerPassed',
  warning: 'layerWarning',
  failed: 'layerFailed',
  pending_review: 'layerPendingReview',
  skipped: 'layerSkipped',
};

export default function AttendanceMethodBadges({
  record,
  sessionValidations,
  compact = false,
  compareMismatch = false,
  selfCheckinTone = 'teal',
  onPhotoClick,
  photoButtonLabel,
  onFaceReviewClick,
}: AttendanceMethodBadgesProps) {
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const t = useTranslations('Admin.AttendanceTable');
  const { summary, stepBadge, faceBadge, gpsBadge, noteBadges } =
    computeAttendanceMethodBadges(record, sessionValidations);

  const paddingClass = compact ? 'px-2 py-0.5 leading-none' : 'px-2.5 py-1';
  const hasCheckInPhoto =
    typeof record.hasPhoto === 'boolean'
      ? record.hasPhoto
      : summary?.layers.face !== 'skipped' &&
        summary?.failureReason !== 'FACE_IMAGE_MISSING' &&
        summary?.failureReason !== 'IP_NOT_ALLOWED';
  const showPhotoBtn =
    Boolean(onPhotoClick) &&
    record.checkInMethod === 'SELF_CHECKIN' &&
    Boolean(record.attendanceId) &&
    hasCheckInPhoto;

  const faceFailureBadges = noteBadges.filter((b) =>
    FACE_NOTE_BADGE_KEYS.has(b.key),
  );
  const nonFaceNoteBadges = noteBadges.filter(
    (b) => !FACE_NOTE_BADGE_KEYS.has(b.key),
  );

  const methodLabel =
    record.checkInMethod === 'SELF_CHECKIN'
      ? t('selfCheckin')
      : record.checkInMethod === 'MANUAL'
        ? t('manual')
        : '—';

  const methodColor =
    record.checkInMethod === 'SELF_CHECKIN'
      ? selfCheckinTone === 'amber'
        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
        : 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20'
      : record.checkInMethod === 'MANUAL'
        ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
        : 'bg-surface-input text-text-muted border-surface-border';

  const formatStepTooltip = (summary: VerificationSummary): string => {
    const gpsDistanceSuffix =
      typeof summary.gpsDistanceMetres === 'number' &&
      Number.isFinite(summary.gpsDistanceMetres)
        ? ` (${Math.round(summary.gpsDistanceMetres)}m)`
        : '';
    const parts = [
      `${t('layerNetwork')}: ${t(OUTCOME_LABEL_KEY[summary.layers.network])}`,
      `${t('layerGps')}: ${t(OUTCOME_LABEL_KEY[summary.layers.gps])}${gpsDistanceSuffix}`,
      `${t('layerFace')}: ${t(OUTCOME_LABEL_KEY[summary.layers.face])}`,
    ];
    return parts.join(' • ');
  };

  const renderBadge = (badge: AttendanceNoteBadgeModel) => {
    const BadgeIcon = ICON_MAP[badge.icon];
    const label = t(badge.labelKey, badge.labelParams);
    const toneClass =
      badge.key === 'PENDING_FACE_REVIEW'
        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40 font-extrabold'
        : TONE_CLASS_MAP[badge.tone];

    const isReviewClickable =
      badge.actionType === 'review' && Boolean(onFaceReviewClick);
    const isPhotoClickable =
      badge.actionType === 'photo' &&
      Boolean(onPhotoClick) &&
      Boolean(record.attendanceId);

    if (isReviewClickable) {
      return (
        <button
          key={badge.key}
          type="button"
          onClick={() => onFaceReviewClick?.(record)}
          title={label}
          className={clsx(
            'inline-flex items-center gap-1 rounded-md text-[11px] font-bold border whitespace-nowrap cursor-pointer transition-all hover:scale-105 active:scale-95',
            paddingClass,
            toneClass,
            badge.pulse && 'animate-pulse',
          )}
        >
          <BadgeIcon size={13} className="shrink-0" />
          <span>{label}</span>
        </button>
      );
    }

    if (isPhotoClickable) {
      return (
        <button
          key={badge.key}
          type="button"
          onClick={() => {
            if (compareMismatch && badge.key === 'LOW_SIMILARITY') setComparisonOpen(true);
            else onPhotoClick?.(record.attendanceId!);
          }}
          title={label}
          className={clsx(
            'inline-flex items-center gap-1 rounded-md text-[11px] font-bold border whitespace-nowrap cursor-pointer hover:bg-red-500/20 transition-colors',
            paddingClass,
            toneClass,
          )}
        >
          <BadgeIcon size={13} className="shrink-0" />
          <span>{label}</span>
        </button>
      );
    }

    return (
      <span
        key={badge.key}
        title={label}
        className={clsx(
          'inline-flex items-center gap-1 rounded-md text-[11px] font-bold border whitespace-nowrap',
          paddingClass,
          toneClass,
          badge.pulse && 'animate-pulse',
        )}
      >
        <BadgeIcon size={13} className="shrink-0" />
        <span>{label}</span>
      </span>
    );
  };

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span
        className={clsx(
          'rounded-md text-[11px] font-bold border whitespace-nowrap',
          paddingClass,
          methodColor,
        )}
      >
        {methodLabel}
      </span>

      {stepBadge && (
        <span
          title={formatStepTooltip(stepBadge.summary)}
          className={clsx(
            'inline-flex items-center gap-1 rounded-md text-[11px] font-extrabold border whitespace-nowrap font-mono',
            paddingClass,
            TONE_CLASS_MAP[stepBadge.tone],
          )}
        >
          {stepBadge.tone === 'emerald' ? (
            <PiChecksBold size={12} className="shrink-0" />
          ) : stepBadge.tone === 'amber' ? (
            <PiCheckCircleBold size={12} className="shrink-0" />
          ) : (
            <PiWarningCircle size={12} className="shrink-0" />
          )}
          <span>
            {t('stepsCount', {
              passed: stepBadge.passed,
              total: stepBadge.total,
            })}
          </span>
        </span>
      )}

      {showPhotoBtn && (
        <button
          type="button"
          onClick={() => onPhotoClick?.(record.attendanceId!)}
          className={clsx(
            'text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 rounded-md border border-blue-500/20 hover:bg-blue-500/20 flex items-center gap-1 trans-all cursor-pointer active:scale-95',
            paddingClass,
          )}
        >
          <PiImageDuotone /> {photoButtonLabel || 'Photo'}
        </button>
      )}

      {faceBadge && renderBadge(faceBadge)}
      {faceFailureBadges.map((badge) => renderBadge(badge))}
      {gpsBadge && renderBadge(gpsBadge)}
      {nonFaceNoteBadges.map((badge) => renderBadge(badge))}
      {comparisonOpen && record.attendanceId && (
        <FaceComparison studentId={record.studentId} attendanceId={record.attendanceId}
          name={record.name} score={summary?.faceSimilarity} onClose={() => setComparisonOpen(false)} />
      )}
    </div>
  );
}
