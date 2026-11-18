import {
  buildVerificationSummary,
  resolveVerificationSummary,
} from './verification-summary.util';

describe('verification-summary.util', () => {
  const allEnabled = {
    networkValidationEnabled: true,
    gpsValidationEnabled: true,
    faceValidationEnabled: true,
  };

  describe('buildVerificationSummary', () => {
    it('computes 3/3 when all enabled layers pass', () => {
      const summary = buildVerificationSummary({
        validations: allEnabled,
        network: 'passed',
        gps: 'passed',
        face: 'passed',
        faceStatus: 'matched',
        faceSimilarity: 0.91,
        gpsDistanceMetres: 18.4,
      });

      expect(summary).toEqual({
        passedSteps: 3,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'passed', face: 'passed' },
        faceStatus: 'matched',
        faceSimilarity: 0.91,
        gpsReason: null,
        gpsDistanceMetres: 18.4,
        failureReason: null,
      });
    });

    it('computes 2/3 when IP and Face pass and GPS has soft warning', () => {
      const summary = buildVerificationSummary({
        validations: allEnabled,
        network: 'passed',
        gps: 'warning',
        face: 'passed',
        faceStatus: 'matched',
        faceSimilarity: 0.88,
        gpsReason: 'OUT_OF_RANGE',
      });

      expect(summary.passedSteps).toBe(2);
      expect(summary.totalSteps).toBe(3);
      expect(summary.layers.gps).toBe('warning');
      expect(summary.gpsReason).toBe('OUT_OF_RANGE');
    });

    it('computes 0/3 when IP fails early', () => {
      const summary = buildVerificationSummary({
        validations: allEnabled,
        network: 'failed',
        gps: 'skipped',
        face: 'skipped',
        faceStatus: 'skipped',
        failureReason: 'IP_NOT_ALLOWED',
      });

      expect(summary.passedSteps).toBe(0);
      expect(summary.totalSteps).toBe(3);
      expect(summary.layers).toEqual({
        network: 'failed',
        gps: 'skipped',
        face: 'skipped',
      });
      expect(summary.failureReason).toBe('IP_NOT_ALLOWED');
    });

    it('computes 2/2 when GPS validation is disabled in session', () => {
      const summary = buildVerificationSummary({
        validations: { ...allEnabled, gpsValidationEnabled: false },
        network: 'passed',
        gps: 'skipped',
        face: 'passed',
        faceStatus: 'auto_registered',
      });

      expect(summary.passedSteps).toBe(2);
      expect(summary.totalSteps).toBe(2);
      expect(summary.faceSimilarity).toBeNull();
    });

    it('computes 1/3 when IP passes, GPS warns, and Face is pending_review', () => {
      const summary = buildVerificationSummary({
        validations: allEnabled,
        network: 'passed',
        gps: 'warning',
        face: 'pending_review',
        faceStatus: 'pending_review',
        gpsReason: 'GPS_MISSING',
      });

      expect(summary.passedSteps).toBe(1);
      expect(summary.totalSteps).toBe(3);
      expect(summary.faceStatus).toBe('pending_review');
      expect(summary.faceSimilarity).toBeNull();
    });
  });

  describe('resolveVerificationSummary', () => {
    it('retains historical verification errors after a manual override', () => {
      const stored = buildVerificationSummary({
        validations: allEnabled,
        network: 'passed',
        gps: 'warning',
        face: 'failed',
        faceStatus: 'failed',
        gpsReason: 'OUT_OF_RANGE',
        failureReason: 'MASK_DETECTED',
      });
      const resolved = resolveVerificationSummary(
        {
          status: 'present',
          checkInMethod: 'MANUAL',
          note: 'MASK_DETECTED',
          verificationSummary: stored,
        },
        null,
        allEnabled,
      );
      expect(resolved?.failureReason).toBe('MASK_DETECTED');
      expect(resolved?.gpsReason).toBe('OUT_OF_RANGE');
    });

    it('returns null for MANUAL or null checkInMethod', () => {
      expect(
        resolveVerificationSummary(
          { status: 'present', checkInMethod: 'MANUAL', note: null },
          null,
          allEnabled,
        ),
      ).toBeNull();
      expect(
        resolveVerificationSummary(
          { status: 'pending', checkInMethod: null, note: null },
          null,
          allEnabled,
        ),
      ).toBeNull();
    });

    it('returns persisted verificationSummary when present on attendance record', () => {
      const stored = buildVerificationSummary({
        validations: {
          networkValidationEnabled: true,
          gpsValidationEnabled: false,
          faceValidationEnabled: true,
        },
        network: 'passed',
        gps: 'skipped',
        face: 'passed',
        faceStatus: 'matched',
        faceSimilarity: 0.93,
      });

      const resolved = resolveVerificationSummary(
        {
          status: 'present',
          checkInMethod: 'SELF_CHECKIN',
          note: null,
          verificationSummary: stored,
        },
        { confidence: 0.93, recognitionResult: 'success' },
        allEnabled,
      );

      expect(resolved).toEqual(stored);
    });

    it('falls back deterministically for legacy rows with [WARNING] OUT_OF_RANGE and detail distance', () => {
      const resolved = resolveVerificationSummary(
        {
          status: 'present',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] [WARNING] OUT_OF_RANGE',
        },
        {
          confidence: 0.89,
          recognitionResult: 'success',
          gpsDistanceMetres: 142.3,
        },
        allEnabled,
      );

      expect(resolved).toEqual({
        passedSteps: 2,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'warning', face: 'passed' },
        faceStatus: 'matched',
        faceSimilarity: 0.89,
        gpsReason: 'OUT_OF_RANGE',
        gpsDistanceMetres: 142.3,
        failureReason: null,
      });
    });

    it('drops synthetic 0 distance when GPS was missing or skipped', () => {
      const missing = buildVerificationSummary({
        validations: allEnabled,
        network: 'passed',
        gps: 'warning',
        face: 'passed',
        faceStatus: 'matched',
        gpsReason: 'GPS_MISSING',
        gpsDistanceMetres: 0,
      });
      expect(missing.gpsDistanceMetres).toBeNull();

      const roomNotFound = buildVerificationSummary({
        validations: allEnabled,
        network: 'passed',
        gps: 'warning',
        face: 'passed',
        faceStatus: 'matched',
        gpsReason: 'ROOM_NOT_FOUND',
        gpsDistanceMetres: 0,
      });
      expect(roomNotFound.gpsDistanceMetres).toBeNull();
    });

    it('falls back for legacy first-time auto-register + late + GPS_MISSING', () => {
      const resolved = resolveVerificationSummary(
        {
          status: 'late',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] LATE (+18m) | [FIRST_TIME_AUTO_REGISTER] | [WARNING] GPS_MISSING',
        },
        { confidence: 1.0, recognitionResult: 'success' },
        allEnabled,
      );

      expect(resolved).toEqual({
        passedSteps: 2,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'warning', face: 'passed' },
        faceStatus: 'auto_registered',
        faceSimilarity: null,
        gpsReason: 'GPS_MISSING',
        gpsDistanceMetres: null,
        failureReason: null,
      });
    });

    it('falls back for legacy PENDING_FACE_REVIEW, FACE_APPROVED, and FACE_REJECTED', () => {
      const pending = resolveVerificationSummary(
        {
          status: 'present',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] PENDING_FACE_REVIEW',
        },
        { confidence: 1.0, recognitionResult: 'success' },
        allEnabled,
      );
      expect(pending?.passedSteps).toBe(2);
      expect(pending?.faceStatus).toBe('pending_review');
      expect(pending?.faceSimilarity).toBeNull();

      const approved = resolveVerificationSummary(
        {
          status: 'present',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] FACE_APPROVED',
        },
        { confidence: 1.0, recognitionResult: 'success' },
        allEnabled,
      );
      expect(approved?.passedSteps).toBe(3);
      expect(approved?.faceStatus).toBe('approved');

      const rejected = resolveVerificationSummary(
        {
          status: 'absent',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] FACE_REJECTED',
        },
        { confidence: 1.0, recognitionResult: 'success' },
        allEnabled,
      );
      expect(rejected?.passedSteps).toBe(2);
      expect(rejected?.layers.face).toBe('failed');
      expect(rejected?.faceStatus).toBe('rejected');
    });

    it('falls back for legacy IP_NOT_ALLOWED failure as 0/3', () => {
      const resolved = resolveVerificationSummary(
        {
          status: 'pending',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] IP_NOT_ALLOWED: 10.0.0.5',
        },
        null,
        allEnabled,
      );

      expect(resolved).toEqual({
        passedSteps: 0,
        totalSteps: 3,
        layers: { network: 'failed', gps: 'skipped', face: 'skipped' },
        faceStatus: 'skipped',
        faceSimilarity: null,
        gpsReason: null,
        gpsDistanceMetres: null,
        failureReason: 'IP_NOT_ALLOWED',
      });
    });

    it('falls back for legacy face failure + GPS warning with similarity in note', () => {
      const resolved = resolveVerificationSummary(
        {
          status: 'pending',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] MASK_DETECTED | OUT_OF_RANGE (similarity: 0.4100)',
        },
        { confidence: 0.41, recognitionResult: 'failed' },
        allEnabled,
      );

      expect(resolved).toEqual({
        passedSteps: 1,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'warning', face: 'failed' },
        faceStatus: 'failed',
        faceSimilarity: 0.41,
        gpsReason: 'OUT_OF_RANGE',
        gpsDistanceMetres: null,
        failureReason: 'MASK_DETECTED',
      });
    });

    it('falls back for legacy LATE_EXCEEDED as face passed (3/3 steps) when no face failure code is present', () => {
      const resolved = resolveVerificationSummary(
        {
          status: 'absent',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] LATE_EXCEEDED (+35m > 30m)',
        },
        {
          confidence: 0.93,
          recognitionResult: 'success',
          gpsDistanceMetres: 38.2,
        },
        allEnabled,
      );

      expect(resolved).toEqual({
        passedSteps: 3,
        totalSteps: 3,
        layers: { network: 'passed', gps: 'passed', face: 'passed' },
        faceStatus: 'matched',
        faceSimilarity: 0.93,
        gpsReason: null,
        gpsDistanceMetres: 38.2,
        failureReason: 'LATE_EXCEEDED',
      });
    });

    it('extracts gpsDistanceMetres from legacy OUT_OF_RANGE note when detail distance is absent', () => {
      const resolved = resolveVerificationSummary(
        {
          status: 'present',
          checkInMethod: 'SELF_CHECKIN',
          note: '[AUTO] [WARNING] OUT_OF_RANGE (142.3m)',
        },
        { confidence: 0.88, recognitionResult: 'success' },
        allEnabled,
      );

      expect(resolved?.gpsReason).toBe('OUT_OF_RANGE');
      expect(resolved?.gpsDistanceMetres).toBe(142.3);
    });
  });
});
