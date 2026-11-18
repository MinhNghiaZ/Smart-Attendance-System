import type {
  FaceVerificationStatus,
  SessionInfo,
  StudentAttendanceRecord,
  VerificationLayerOutcome,
  VerificationSummary,
} from '@/lib/api/hooks/attendance';

export type BadgeTone =
  | 'emerald'
  | 'amber'
  | 'orange'
  | 'red'
  | 'rose'
  | 'purple'
  | 'sky'
  | 'blue'
  | 'slate';

export type BadgeIconKey =
  | 'checks'
  | 'check_circle'
  | 'user_focus'
  | 'user_plus'
  | 'clock'
  | 'mask'
  | 'map_pin'
  | 'wifi_slash'
  | 'shield_warning'
  | 'warning'
  | 'users_three'
  | 'camera_slash'
  | 'lock';

export interface StepBadgeModel {
  passed: number;
  total: number;
  tone: 'emerald' | 'amber' | 'red';
  summary: VerificationSummary;
}

export interface AttendanceNoteBadgeModel {
  key: string;
  labelKey: string;
  labelParams?: Record<string, string | number>;
  tone: BadgeTone;
  icon: BadgeIconKey;
  actionType?: 'photo' | 'review';
  pulse?: boolean;
}

export interface AttendanceMethodBadgesModel {
  summary: VerificationSummary | null;
  stepBadge: StepBadgeModel | null;
  faceBadge: AttendanceNoteBadgeModel | null;
  gpsBadge: AttendanceNoteBadgeModel | null;
  noteBadges: AttendanceNoteBadgeModel[];
}

const DEFAULT_VALIDATIONS: SessionInfo['validations'] = {
  networkValidationEnabled: true,
  gpsValidationEnabled: true,
  faceValidationEnabled: true,
};

const GPS_WARNING_CODES = [
  'OUT_OF_RANGE',
  'GPS_MISSING',
  'ROOM_NOT_FOUND',
  'INVALID_COORDS',
] as const;

const FACE_FAILURE_CODES = [
  'FACE_IMAGE_MISSING',
  'FACE_NOT_FOUND',
  'FACE_NOT_FRONTAL',
  'MULTIPLE_FACES',
  'MASK_DETECTED',
  'LIVENESS_FAILED',
  'LOW_SIMILARITY',
  'FACE_RECOGNITION_BELOW_THRESHOLD',
  'NOT_REGISTERED',
  'AI_ERROR',
] as const;

function extractSimilarityFromNote(note: string): number | null {
  const match = note.match(/similarity:\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractDistanceFromNote(note: string): number | null {
  const match =
    note.match(/OUT_OF_RANGE\s*\(\s*([0-9]+(?:\.[0-9]+)?)\s*m\s*\)/i) ??
    note.match(/distance:\s*([0-9]+(?:\.[0-9]+)?)\s*m/i);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isPendingFaceReviewRecord(
  record: Pick<StudentAttendanceRecord, 'note' | 'verificationSummary'> & Partial<Pick<StudentAttendanceRecord, 'checkInMethod'>>,
): boolean {
  if (record.checkInMethod === 'MANUAL') return false;
  if (record.verificationSummary) {
    return record.verificationSummary.faceStatus === 'pending_review';
  }
  return Boolean(record.note?.includes('PENDING_FACE_REVIEW'));
}

/**
 * Filters queued face-review items against loaded roster records so manual
 * overrides and already-resolved reviews never stay open in the modal queue.
 */
export function filterActiveFaceReviewQueue<
  TItem extends { attendanceId: string; studentId: string },
>(
  queue: readonly TItem[],
  records: readonly Pick<
    StudentAttendanceRecord,
    'attendanceId' | 'studentId' | 'checkInMethod' | 'note' | 'verificationSummary'
  >[],
): TItem[] {
  return queue.filter((item) => {
    const record = records.find(
      (r) =>
        (item.attendanceId && r.attendanceId === item.attendanceId) ||
        r.studentId === item.studentId,
    );
    if (!record) return true;
    if (record.checkInMethod === 'MANUAL') return false;
    if (
      record.note?.includes('FACE_APPROVED') ||
      record.note?.includes('FACE_REJECTED')
    ) {
      return false;
    }
    if (record.note?.includes('PENDING_FACE_REVIEW')) return true;
    return isPendingFaceReviewRecord(record);
  });
}

export function sortStudentsWithPendingReviewFirst<
  T extends Pick<StudentAttendanceRecord, 'note' | 'verificationSummary'> &
    Partial<Pick<StudentAttendanceRecord, 'checkInMethod'>>,
>(records: readonly T[]): T[] {
  return [...records].sort((a, b) => {
    const aPending = isPendingFaceReviewRecord(a) ? 0 : 1;
    const bPending = isPendingFaceReviewRecord(b) ? 0 : 1;
    return aPending - bPending;
  });
}

function shouldKeepSimilarity(faceStatus: FaceVerificationStatus): boolean {
  return faceStatus === 'matched' || faceStatus === 'failed';
}

function resolveFallbackSummary(
  record: StudentAttendanceRecord,
  validations: SessionInfo['validations'],
): VerificationSummary | null {
  if (record.checkInMethod !== 'SELF_CHECKIN') return null;

  if (record.verificationSummary) {
    return record.verificationSummary;
  }

  const note = record.note ?? '';
  const ipFailed = note.includes('IP_NOT_ALLOWED');
  const gpsReason =
    GPS_WARNING_CODES.find((code) => note.includes(code)) ?? null;
  const faceFailureCode =
    FACE_FAILURE_CODES.find((code) => note.includes(code)) ?? null;

  const network: VerificationLayerOutcome = !validations.networkValidationEnabled
    ? 'skipped'
    : ipFailed
      ? 'failed'
      : 'passed';

  const gps: VerificationLayerOutcome =
    !validations.gpsValidationEnabled || ipFailed
      ? 'skipped'
      : gpsReason
        ? 'warning'
        : 'passed';

  let face: VerificationLayerOutcome;
  let faceStatus: FaceVerificationStatus;
  let failureReason: string | null = ipFailed ? 'IP_NOT_ALLOWED' : null;

  if (!validations.faceValidationEnabled || ipFailed) {
    face = 'skipped';
    faceStatus = 'skipped';
  } else if (note.includes('PENDING_FACE_REVIEW')) {
    face = 'pending_review';
    faceStatus = 'pending_review';
  } else if (note.includes('FACE_REJECTED')) {
    face = 'failed';
    faceStatus = 'rejected';
    failureReason = 'FACE_REJECTED';
  } else if (note.includes('FACE_APPROVED')) {
    face = 'passed';
    faceStatus = 'approved';
  } else if (note.includes('FIRST_TIME_AUTO_REGISTER')) {
    face = 'passed';
    faceStatus = 'auto_registered';
  } else if (faceFailureCode) {
    face = 'failed';
    faceStatus = 'failed';
    failureReason = faceFailureCode;
  } else if (note.includes('LATE_EXCEEDED')) {
    face = 'passed';
    faceStatus = 'matched';
    failureReason = 'LATE_EXCEEDED';
  } else if (record.status === 'present' || record.status === 'late') {
    face = 'passed';
    faceStatus = 'matched';
  } else {
    face = 'failed';
    faceStatus = 'failed';
    failureReason = null;
  }

  const entries: Array<[boolean, VerificationLayerOutcome]> = [
    [validations.networkValidationEnabled, network],
    [validations.gpsValidationEnabled, gps],
    [validations.faceValidationEnabled, face],
  ];
  let totalSteps = 0;
  let passedSteps = 0;
  for (const [enabled, outcome] of entries) {
    if (!enabled) continue;
    totalSteps += 1;
    if (outcome === 'passed') passedSteps += 1;
  }

  const rawSimilarity =
    extractSimilarityFromNote(note) ??
    (typeof record.confidence === 'number' && Number.isFinite(record.confidence)
      ? record.confidence
      : null);

  return {
    passedSteps,
    totalSteps,
    layers: { network, gps, face },
    faceStatus,
    faceSimilarity: shouldKeepSimilarity(faceStatus) ? rawSimilarity : null,
    gpsReason,
    gpsDistanceMetres:
      gps === 'passed' || gpsReason === 'OUT_OF_RANGE'
        ? extractDistanceFromNote(note)
        : null,
    failureReason,
  };
}

interface StaticBadgeRule {
  key: string;
  matches: (text: string) => boolean;
  labelKey: string;
  tone: BadgeTone;
  icon: BadgeIconKey;
  actionType?: 'photo';
}

const STATIC_NOTE_RULES: StaticBadgeRule[] = [
  // 1. Face / AI reasons
  {
    key: 'MASK_DETECTED',
    matches: (t) => t.includes('MASK_DETECTED'),
    labelKey: 'reasonMaskDetected',
    tone: 'rose',
    icon: 'mask',
  },
  {
    key: 'FACE_NOT_FRONTAL',
    matches: (t) => t.includes('FACE_NOT_FRONTAL'),
    labelKey: 'reasonFaceNotFrontal',
    tone: 'red',
    icon: 'warning',
  },
  {
    key: 'FACE_NOT_FOUND',
    matches: (t) => t.includes('FACE_NOT_FOUND'),
    labelKey: 'reasonFaceNotFound',
    tone: 'red',
    icon: 'warning',
  },
  {
    key: 'MULTIPLE_FACES',
    matches: (t) => t.includes('MULTIPLE_FACES'),
    labelKey: 'reasonMultipleFaces',
    tone: 'red',
    icon: 'users_three',
  },
  {
    key: 'LIVENESS_FAILED',
    matches: (t) => t.includes('LIVENESS_FAILED'),
    labelKey: 'reasonLivenessFailed',
    tone: 'red',
    icon: 'shield_warning',
  },
  {
    key: 'FACE_IMAGE_MISSING',
    matches: (t) => t.includes('FACE_IMAGE_MISSING'),
    labelKey: 'reasonFaceImageMissing',
    tone: 'red',
    icon: 'camera_slash',
  },
  {
    key: 'NOT_REGISTERED',
    matches: (t) => t.includes('NOT_REGISTERED'),
    labelKey: 'reasonNotRegistered',
    tone: 'amber',
    icon: 'warning',
  },
  {
    key: 'AI_ERROR',
    matches: (t) => t.includes('AI_ERROR'),
    labelKey: 'reasonAiError',
    tone: 'red',
    icon: 'warning',
  },
  // 2. Network
  {
    key: 'IP_NOT_ALLOWED',
    matches: (t) => t.includes('IP_NOT_ALLOWED'),
    labelKey: 'reasonIpNotAllowed',
    tone: 'rose',
    icon: 'wifi_slash',
  },
  // 3. GPS
  {
    key: 'OUT_OF_RANGE',
    matches: (t) => t.includes('OUT_OF_RANGE'),
    labelKey: 'reasonOutOfRange',
    tone: 'orange',
    icon: 'map_pin',
  },
  {
    key: 'GPS_MISSING',
    matches: (t) => t.includes('GPS_MISSING'),
    labelKey: 'reasonGpsMissing',
    tone: 'orange',
    icon: 'map_pin',
  },
  {
    key: 'ROOM_NOT_FOUND',
    matches: (t) => t.includes('ROOM_NOT_FOUND'),
    labelKey: 'reasonRoomNotFound',
    tone: 'orange',
    icon: 'map_pin',
  },
  {
    key: 'INVALID_COORDS',
    matches: (t) => t.includes('INVALID_COORDS'),
    labelKey: 'reasonInvalidCoords',
    tone: 'orange',
    icon: 'map_pin',
  },
  // 4. Time / Guard
  {
    key: 'LATE_EXCEEDED',
    matches: (t) => t.includes('LATE_EXCEEDED'),
    labelKey: 'reasonLateExceeded',
    tone: 'red',
    icon: 'clock',
  },
  {
    key: 'CHECKIN_EXPIRED',
    matches: (t) => t.includes('CHECKIN_EXPIRED'),
    labelKey: 'reasonCheckinExpired',
    tone: 'red',
    icon: 'clock',
  },
  {
    key: 'LOCKED_BY_MANUAL',
    matches: (t) => t.includes('LOCKED_BY_MANUAL'),
    labelKey: 'reasonLockedByManual',
    tone: 'slate',
    icon: 'lock',
  },
];

function buildFaceStatusBadge(
  summary: VerificationSummary | null,
  validations: SessionInfo['validations'],
): AttendanceNoteBadgeModel | null {
  if (!summary) return null;

  switch (summary.faceStatus) {
    case 'pending_review':
      return {
        key: 'PENDING_FACE_REVIEW',
        labelKey: 'facePendingReview',
        tone: 'amber',
        icon: 'clock',
        actionType: 'review',
        pulse: true,
      };
    case 'approved':
      return {
        key: 'FACE_APPROVED',
        labelKey: 'faceApproved',
        tone: 'emerald',
        icon: 'checks',
      };
    case 'rejected':
      return {
        key: 'FACE_REJECTED',
        labelKey: 'faceRejected',
        tone: 'red',
        icon: 'warning',
      };
    case 'auto_registered':
      return {
        key: 'FIRST_TIME_AUTO_REGISTER',
        labelKey: 'faceAutoRegistered',
        tone: 'sky',
        icon: 'user_plus',
      };
    case 'matched': {
      const score =
        typeof summary.faceSimilarity === 'number' &&
        summary.faceSimilarity >= 0 &&
        summary.faceSimilarity <= 1
          ? Math.round(summary.faceSimilarity * 100)
          : null;
      return score !== null
        ? {
            key: 'FACE_MATCHED',
            labelKey: 'faceMatchedWithScore',
            labelParams: { score },
            tone: 'emerald',
            icon: 'user_focus',
          }
        : {
            key: 'FACE_MATCHED',
            labelKey: 'faceMatched',
            tone: 'emerald',
            icon: 'user_focus',
          };
    }
    case 'skipped':
      return validations.faceValidationEnabled
        ? null
        : {
            key: 'FACE_SKIPPED',
            labelKey: 'faceSkipped',
            tone: 'slate',
            icon: 'user_focus',
          };
    case 'failed':
    default:
      return null;
  }
}

function getRoundedDistanceMetres(
  summary: VerificationSummary | null | undefined,
): number | null {
  if (
    typeof summary?.gpsDistanceMetres === 'number' &&
    Number.isFinite(summary.gpsDistanceMetres) &&
    summary.gpsDistanceMetres >= 0
  ) {
    return Math.round(summary.gpsDistanceMetres);
  }
  return null;
}

function buildGpsStatusBadge(
  summary: VerificationSummary | null,
  validations: SessionInfo['validations'],
): AttendanceNoteBadgeModel | null {
  if (!summary) return null;

  if (
    summary.layers.gps === 'skipped' &&
    !validations.gpsValidationEnabled &&
    summary.layers.network !== 'failed'
  ) {
    return {
      key: 'GPS_SKIPPED',
      labelKey: 'gpsSkipped',
      tone: 'slate',
      icon: 'map_pin',
    };
  }

  if (summary.layers.gps !== 'passed') {
    return null;
  }

  const distance = getRoundedDistanceMetres(summary);
  return distance !== null
    ? {
        key: 'GPS_WITHIN_RANGE',
        labelKey: 'gpsWithDistance',
        labelParams: { distance },
        tone: 'emerald',
        icon: 'map_pin',
      }
    : {
        key: 'GPS_WITHIN_RANGE',
        labelKey: 'gpsPassed',
        tone: 'emerald',
        icon: 'map_pin',
      };
}

export function computeAttendanceMethodBadges(
  record: StudentAttendanceRecord,
  sessionValidations?: SessionInfo['validations'],
): AttendanceMethodBadgesModel {
  const validations = sessionValidations ?? DEFAULT_VALIDATIONS;
  const summary = resolveFallbackSummary(record, validations);

  let stepBadge: StepBadgeModel | null = null;
  if (summary && summary.totalSteps > 0) {
    const isRejectedOrPending =
      !isPendingFaceReviewRecord(record) &&
      (record.status === 'pending' || record.status === 'absent');
    const tone: StepBadgeModel['tone'] = isRejectedOrPending
      ? 'red'
      : summary.passedSteps >= summary.totalSteps
        ? 'emerald'
        : 'amber';
    stepBadge = {
      passed: summary.passedSteps,
      total: summary.totalSteps,
      tone,
      summary,
    };
  }

  const faceBadge = buildFaceStatusBadge(summary, validations);
  const gpsBadge = buildGpsStatusBadge(summary, validations);

  const combinedSource = [
    record.note ?? '',
    summary?.failureReason ?? '',
    summary?.gpsReason ?? '',
    record.checkInMethod === 'MANUAL' ? record.verificationSummary?.failureReason ?? '' : '',
    record.checkInMethod === 'MANUAL' ? record.verificationSummary?.gpsReason ?? '' : '',
  ]
    .filter(Boolean)
    .join(' | ');

  // Persisted outcomes describe the current attempt. Notes may still contain
  // historical errors, so only use them as verification evidence for legacy rows.
  const sourceForReason = (code: string): string => {
    if (!summary) return combinedSource;
    if ((FACE_FAILURE_CODES as readonly string[]).includes(code)) {
      if (summary.faceStatus !== 'failed') return '';
      return record.verificationSummary
        ? summary.failureReason ?? ''
        : combinedSource;
    }
    if ((GPS_WARNING_CODES as readonly string[]).includes(code)) {
      if (summary.layers.gps !== 'warning' && summary.layers.gps !== 'failed') return '';
      return record.verificationSummary
        ? summary.gpsReason ?? ''
        : combinedSource;
    }
    if (code === 'IP_NOT_ALLOWED') {
      return summary.layers.network === 'failed'
        ? summary.failureReason ?? ''
        : '';
    }
    if (code === 'LATE_EXCEEDED' && record.verificationSummary) {
      return summary.failureReason ?? '';
    }
    return combinedSource;
  };

  const noteBadges: AttendanceNoteBadgeModel[] = [];
  const seenKeys = new Set<string>();

  if (combinedSource) {
    const isFaceMismatch =
      sourceForReason('LOW_SIMILARITY').includes('LOW_SIMILARITY') ||
      sourceForReason('FACE_RECOGNITION_BELOW_THRESHOLD').includes('FACE_RECOGNITION_BELOW_THRESHOLD');

    // Insert static rules; place LOW_SIMILARITY after the matching failure reason
    for (const rule of STATIC_NOTE_RULES) {
      if (rule.key === 'FACE_NOT_FOUND' && isFaceMismatch && !seenKeys.has('LOW_SIMILARITY')) {
        seenKeys.add('LOW_SIMILARITY');
        const score =
          typeof summary?.faceSimilarity === 'number' &&
          summary.faceSimilarity >= 0 &&
          summary.faceSimilarity <= 1
            ? Math.round(summary.faceSimilarity * 100)
            : null;
        noteBadges.push(
          score !== null
            ? {
                key: 'LOW_SIMILARITY',
                labelKey: 'reasonLowSimilarityWithScore',
                labelParams: { score },
                tone: 'red',
                icon: 'user_focus',
                actionType: 'photo',
              }
            : {
                key: 'LOW_SIMILARITY',
                labelKey: 'reasonLowSimilarity',
                tone: 'red',
                icon: 'user_focus',
                actionType: 'photo',
              },
        );
      }

      if (rule.matches(sourceForReason(rule.key)) && !seenKeys.has(rule.key)) {
        seenKeys.add(rule.key);
        const distance =
          rule.key === 'OUT_OF_RANGE'
            ? getRoundedDistanceMetres(summary)
            : null;
        noteBadges.push({
          key: rule.key,
          labelKey:
            distance !== null ? 'reasonOutOfRangeWithDistance' : rule.labelKey,
          ...(distance !== null ? { labelParams: { distance } } : {}),
          tone: rule.tone,
          icon: rule.icon,
          actionType: rule.actionType,
        });
      }
    }

    // If isFaceMismatch matched and wasn't inserted before FACE_NOT_FOUND yet, insert in Face section
    if (isFaceMismatch && !seenKeys.has('LOW_SIMILARITY')) {
      seenKeys.add('LOW_SIMILARITY');
      const score =
        typeof summary?.faceSimilarity === 'number' &&
        summary.faceSimilarity >= 0 &&
        summary.faceSimilarity <= 1
          ? Math.round(summary.faceSimilarity * 100)
          : null;
      const mismatchBadge: AttendanceNoteBadgeModel =
        score !== null
          ? {
              key: 'LOW_SIMILARITY',
              labelKey: 'reasonLowSimilarityWithScore',
              labelParams: { score },
              tone: 'red',
              icon: 'user_focus',
              actionType: 'photo',
            }
          : {
              key: 'LOW_SIMILARITY',
              labelKey: 'reasonLowSimilarity',
              tone: 'red',
              icon: 'user_focus',
              actionType: 'photo',
            };
      // Keep face failures grouped before GPS/Network/Time badges
      const firstNonFaceIdx = noteBadges.findIndex((b) =>
        [
          'IP_NOT_ALLOWED',
          'OUT_OF_RANGE',
          'GPS_MISSING',
          'ROOM_NOT_FOUND',
          'INVALID_COORDS',
          'LATE_EXCEEDED',
          'CHECKIN_EXPIRED',
          'LOCKED_BY_MANUAL',
        ].includes(b.key),
      );
      if (firstNonFaceIdx === -1) {
        noteBadges.push(mismatchBadge);
      } else {
        noteBadges.splice(firstNonFaceIdx, 0, mismatchBadge);
      }
    }

    // Check LATE (+Xm) only if LATE_EXCEEDED wasn't matched
    if (record.status === 'late' && !seenKeys.has('LATE_EXCEEDED') && /\bLATE\b/.test(combinedSource)) {
      const m = combinedSource.match(/\+(\d+)m/)?.[1] || '15';
      noteBadges.push({
        key: 'LATE',
        labelKey: 'reasonLate',
        labelParams: { minutes: m },
        tone: 'amber',
        icon: 'clock',
      });
    }
  }

  return {
    summary,
    stepBadge,
    faceBadge,
    gpsBadge,
    noteBadges,
  };
}

export const FACE_NOTE_BADGE_KEYS = new Set<string>([
  'MASK_DETECTED',
  'LOW_SIMILARITY',
  'FACE_NOT_FOUND',
  'FACE_NOT_FRONTAL',
  'MULTIPLE_FACES',
  'LIVENESS_FAILED',
  'FACE_IMAGE_MISSING',
  'NOT_REGISTERED',
  'AI_ERROR',
]);

export interface ExportedAttendanceRowInfo {
  methodLabel: string;
  stepsLabel: string;
  badgesSummary: string;
  statusLabel: string;
}

export function formatAttendanceRecordForExport(
  record: StudentAttendanceRecord,
  sessionValidations: SessionInfo['validations'] | undefined,
  tTable: (key: string, values?: Record<string, string | number>) => string,
): ExportedAttendanceRowInfo {
  const { stepBadge, faceBadge, gpsBadge, noteBadges } =
    computeAttendanceMethodBadges(record, sessionValidations);

  const methodLabel =
    record.checkInMethod === 'SELF_CHECKIN'
      ? tTable('selfCheckin')
      : record.checkInMethod === 'MANUAL'
        ? tTable('manual')
        : '—';

  const stepsLabel = stepBadge
    ? tTable('stepsCount', {
        passed: stepBadge.passed,
        total: stepBadge.total,
      })
    : '—';

  const faceFailureBadges = noteBadges.filter((b) =>
    FACE_NOTE_BADGE_KEYS.has(b.key),
  );
  const nonFaceNoteBadges = noteBadges.filter(
    (b) => !FACE_NOTE_BADGE_KEYS.has(b.key),
  );

  const orderedBadges: AttendanceNoteBadgeModel[] = [
    ...(faceBadge ? [faceBadge] : []),
    ...faceFailureBadges,
    ...(gpsBadge ? [gpsBadge] : []),
    ...nonFaceNoteBadges,
  ];

  const badgeTexts = orderedBadges.map((b) =>
    tTable(b.labelKey, b.labelParams),
  );

  const badgesSummary = badgeTexts.length > 0 ? badgeTexts.join(' • ') : '—';

  const statusLabel = isPendingFaceReviewRecord(record)
    ? tTable('pendingFaceReviewBtn')
    : tTable(record.status);

  return {
    methodLabel,
    stepsLabel,
    badgesSummary,
    statusLabel,
  };
}
