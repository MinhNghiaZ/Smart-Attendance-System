export type VerificationLayerOutcome =
  | 'passed'
  | 'warning'
  | 'failed'
  | 'pending_review'
  | 'skipped';

export type FaceVerificationStatus =
  | 'matched'
  | 'auto_registered'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'failed'
  | 'skipped';

export interface SessionValidationFlags {
  networkValidationEnabled: boolean;
  gpsValidationEnabled: boolean;
  faceValidationEnabled: boolean;
}

export interface VerificationSummary {
  passedSteps: number;
  totalSteps: number;
  layers: {
    network: VerificationLayerOutcome;
    gps: VerificationLayerOutcome;
    face: VerificationLayerOutcome;
  };
  faceStatus: FaceVerificationStatus;
  faceSimilarity: number | null;
  gpsReason: string | null;
  gpsDistanceMetres: number | null;
  failureReason: string | null;
}

export interface BuildVerificationSummaryInput {
  validations: SessionValidationFlags;
  network: VerificationLayerOutcome;
  gps: VerificationLayerOutcome;
  face: VerificationLayerOutcome;
  faceStatus: FaceVerificationStatus;
  faceSimilarity?: number | null;
  gpsReason?: string | null;
  gpsDistanceMetres?: number | null;
  failureReason?: string | null;
}

const GPS_WARNING_CODES = [
  'OUT_OF_RANGE',
  'GPS_MISSING',
  'ROOM_NOT_FOUND',
  'INVALID_COORDS',
] as const;

const FACE_FAILURE_CODES = [
  'FACE_IMAGE_MISSING',
  'FACE_NOT_FOUND',
  'FACE_TOO_CLOSE',
  'FACE_NOT_FRONTAL',
  'MULTIPLE_FACES',
  'MASK_DETECTED',
  'LIVENESS_FAILED',
  'LOW_SIMILARITY',
  'FACE_RECOGNITION_BELOW_THRESHOLD',
  'NOT_REGISTERED',
  'AI_ERROR',
] as const;

function countPassedSteps(
  validations: SessionValidationFlags,
  layers: VerificationSummary['layers'],
): { passedSteps: number; totalSteps: number } {
  const entries: Array<[boolean, VerificationLayerOutcome]> = [
    [validations.networkValidationEnabled, layers.network],
    [validations.gpsValidationEnabled, layers.gps],
    [validations.faceValidationEnabled, layers.face],
  ];

  let totalSteps = 0;
  let passedSteps = 0;
  for (const [enabled, outcome] of entries) {
    if (!enabled) continue;
    totalSteps += 1;
    if (outcome === 'passed') passedSteps += 1;
  }

  return { passedSteps, totalSteps };
}

function shouldKeepSimilarity(faceStatus: FaceVerificationStatus): boolean {
  return faceStatus === 'matched' || faceStatus === 'failed';
}

function shouldKeepGpsDistance(
  gpsOutcome: VerificationLayerOutcome,
  gpsReason: string | null | undefined,
): boolean {
  return gpsOutcome === 'passed' || gpsReason === 'OUT_OF_RANGE';
}

function normalizeDistanceMetres(
  value: number | null | undefined,
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Number(value.toFixed(1));
}

/**
 * Build a persisted verification summary snapshot at check-in time.
 */
export function buildVerificationSummary(
  input: BuildVerificationSummaryInput,
): VerificationSummary {
  const layers = {
    network: input.network,
    gps: input.gps,
    face: input.face,
  };
  const { passedSteps, totalSteps } = countPassedSteps(
    input.validations,
    layers,
  );
  const rawSimilarity =
    typeof input.faceSimilarity === 'number' &&
    Number.isFinite(input.faceSimilarity)
      ? input.faceSimilarity
      : null;

  return {
    passedSteps,
    totalSteps,
    layers,
    faceStatus: input.faceStatus,
    faceSimilarity: shouldKeepSimilarity(input.faceStatus)
      ? rawSimilarity
      : null,
    gpsReason: input.gpsReason ?? null,
    gpsDistanceMetres: shouldKeepGpsDistance(layers.gps, input.gpsReason)
      ? normalizeDistanceMetres(input.gpsDistanceMetres)
      : null,
    failureReason: input.failureReason ?? null,
  };
}

function isStoredSummary(value: unknown): value is VerificationSummary {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  const layers = candidate.layers as Record<string, unknown> | undefined;
  return (
    typeof candidate.passedSteps === 'number' &&
    typeof candidate.totalSteps === 'number' &&
    typeof candidate.faceStatus === 'string' &&
    !!layers &&
    typeof layers.network === 'string' &&
    typeof layers.gps === 'string' &&
    typeof layers.face === 'string'
  );
}

function extractGpsReason(note: string): string | null {
  for (const code of GPS_WARNING_CODES) {
    if (note.includes(code)) return code;
  }
  return null;
}

function extractFaceFailureCode(note: string): string | null {
  for (const code of FACE_FAILURE_CODES) {
    if (note.includes(code)) return code;
  }
  return null;
}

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

/**
 * Resolve a verification summary for a session attendance record.
 * Uses the persisted JSON snapshot when present; otherwise derives it
 * deterministically from legacy status/note/detail fields.
 */
export function resolveVerificationSummary(
  attendance: {
    status: string;
    checkInMethod: string | null;
    note?: string | null;
    verificationSummary?: unknown;
  } | null,
  detail: {
    confidence?: number | null;
    recognitionResult?: string | null;
    gpsDistanceMetres?: number | null;
  } | null,
  validations: SessionValidationFlags,
): VerificationSummary | null {
  if (!attendance) {
    return null;
  }

  if (isStoredSummary(attendance.verificationSummary)) {
    const stored = attendance.verificationSummary;
    const rawSimilarity =
      stored.faceSimilarity ??
      (typeof detail?.confidence === 'number' ? detail.confidence : null);
    const rawDistance =
      stored.gpsDistanceMetres ?? detail?.gpsDistanceMetres ?? null;
    return {
      passedSteps: stored.passedSteps,
      totalSteps: stored.totalSteps,
      layers: { ...stored.layers },
      faceStatus: stored.faceStatus,
      faceSimilarity: shouldKeepSimilarity(stored.faceStatus)
        ? rawSimilarity
        : null,
      gpsReason: stored.gpsReason ?? null,
      gpsDistanceMetres: shouldKeepGpsDistance(
        stored.layers.gps,
        stored.gpsReason,
      )
        ? normalizeDistanceMetres(rawDistance)
        : null,
      failureReason: stored.failureReason ?? null,
    };
  }

  if (attendance.checkInMethod !== 'SELF_CHECKIN') return null;

  const note = attendance.note ?? '';
  const ipFailed = note.includes('IP_NOT_ALLOWED');
  const gpsReason = extractGpsReason(note);
  const faceFailureCode = extractFaceFailureCode(note);

  const network: VerificationLayerOutcome =
    !validations.networkValidationEnabled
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
  } else if (attendance.status === 'present' || attendance.status === 'late') {
    face = 'passed';
    faceStatus = 'matched';
  } else {
    face = 'failed';
    faceStatus = 'failed';
    failureReason = null;
  }

  const noteSimilarity = extractSimilarityFromNote(note);
  const rawSimilarity =
    noteSimilarity ??
    (typeof detail?.confidence === 'number' &&
    Number.isFinite(detail.confidence)
      ? detail.confidence
      : null);
  const rawDistance =
    detail?.gpsDistanceMetres ?? extractDistanceFromNote(note) ?? null;

  return buildVerificationSummary({
    validations,
    network,
    gps,
    face,
    faceStatus,
    faceSimilarity: rawSimilarity,
    gpsReason,
    gpsDistanceMetres: rawDistance,
    failureReason,
  });
}
