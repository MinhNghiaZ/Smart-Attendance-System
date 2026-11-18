import { describe, it, expect } from 'vitest';
import {
  computeAttendanceMethodBadges,
  filterActiveFaceReviewQueue,
  formatAttendanceRecordForExport,
  isPendingFaceReviewRecord,
  sortStudentsWithPendingReviewFirst,
} from '../attendanceBadges';
import type { StudentAttendanceRecord } from '@/lib/api/hooks/attendance';

function makeRecord(
  overrides: Partial<StudentAttendanceRecord> = {},
): StudentAttendanceRecord {
  return {
    enrollmentId: 'enr-1',
    studentId: 'stu-1',
    mssv: '2231220029',
    name: 'Phạm Minh Luân',
    email: 'luan@eiu.edu.vn',
    avatarUrl: null,
    faceRegistered: true,
    attendanceId: 'att-1',
    status: 'present',
    checkInMethod: 'SELF_CHECKIN',
    checkedInAt: '2026-11-12T00:44:10.000Z',
    note: null,
    confidence: 0.92,
    deviceInfo: 'Chrome',
    ipAddress: '172.16.1.10',
    isOverridden: false,
    updatedBy: null,
    updatedAt: null,
    ...overrides,
  };
}

describe('computeAttendanceMethodBadges', () => {
  it.each(['present', 'late', 'absent', 'excused'] as const)('preserves historical errors and the manual %s decision', (status) => {
    const record = makeRecord({
      status, checkInMethod: 'MANUAL', note: '[AUTO] MASK_DETECTED | CHECKIN_EXPIRED',
      verificationSummary: {
        passedSteps: 1, totalSteps: 3,
        layers: { network: 'passed', gps: 'warning', face: 'pending_review' },
        faceStatus: 'pending_review', faceSimilarity: null, gpsReason: 'OUT_OF_RANGE',
        gpsDistanceMetres: 200, failureReason: null,
      },
    });
    const result = computeAttendanceMethodBadges(record);
    expect(result.noteBadges.map((badge) => badge.key)).toEqual(expect.arrayContaining(['MASK_DETECTED', 'CHECKIN_EXPIRED', 'OUT_OF_RANGE']));
    expect(result.stepBadge).toBeNull();
    expect(isPendingFaceReviewRecord(record)).toBe(false);
    expect(formatAttendanceRecordForExport(record, undefined, (key) => key).statusLabel).toBe(status);
  });

  it('shows an expiry tag without inventing verification for a student who never checked in', () => {
    const record = makeRecord({ status: 'absent', checkInMethod: null, checkedInAt: null, note: '[AUTO] CHECKIN_EXPIRED' });
    const result = computeAttendanceMethodBadges(record);
    expect(result.stepBadge).toBeNull();
    expect(result.faceBadge).toBeNull();
    expect(result.noteBadges).toContainEqual(expect.objectContaining({
      key: 'CHECKIN_EXPIRED', labelKey: 'reasonCheckinExpired', icon: 'clock',
    }));
    const exported = formatAttendanceRecordForExport(record, undefined, (key) => key);
    expect(exported.badgesSummary).toContain('reasonCheckinExpired');
  });

  it('keeps the face failure badge alongside the expiry tag', () => {
    const result = computeAttendanceMethodBadges(makeRecord({
      status: 'absent', note: '[AUTO] MASK_DETECTED | CHECKIN_EXPIRED',
      verificationSummary: {
        passedSteps: 2, totalSteps: 3,
        layers: { network: 'passed', gps: 'passed', face: 'failed' },
        faceStatus: 'failed', faceSimilarity: null, gpsReason: null,
        gpsDistanceMetres: null, failureReason: 'MASK_DETECTED',
      },
    }));
    expect(result.noteBadges.map((b) => b.key)).toEqual(expect.arrayContaining(['MASK_DETECTED', 'CHECKIN_EXPIRED']));
  });

  it('returns null stepBadge and faceBadge for MANUAL or null checkInMethod', () => {
    const manual = computeAttendanceMethodBadges(
      makeRecord({ checkInMethod: 'MANUAL', note: 'Xin phép' }),
    );
    expect(manual.stepBadge).toBeNull();
    expect(manual.faceBadge).toBeNull();
    expect(manual.noteBadges).toEqual([]);

    const unrecorded = computeAttendanceMethodBadges(
      makeRecord({ checkInMethod: null, status: 'pending' }),
    );
    expect(unrecorded.stepBadge).toBeNull();
    expect(unrecorded.faceBadge).toBeNull();
  });

  it('shows 3/3 emerald stepBadge and matched faceBadge with score when all layers pass', () => {
    const result = computeAttendanceMethodBadges(
      makeRecord({
        status: 'present',
        confidence: 0.914,
        note: null,
      }),
    );

    expect(result.stepBadge).toMatchObject({
      passed: 3,
      total: 3,
      tone: 'emerald',
    });
    expect(result.faceBadge).toMatchObject({
      key: 'FACE_MATCHED',
      labelKey: 'faceMatchedWithScore',
      labelParams: { score: 91 },
      tone: 'emerald',
    });
    expect(result.noteBadges).toEqual([]);
  });

  it('shows 2/3 amber stepBadge + matched faceBadge + OUT_OF_RANGE badge when GPS warns', () => {
    const result = computeAttendanceMethodBadges(
      makeRecord({
        status: 'present',
        confidence: 0.87,
        note: '[AUTO] [WARNING] OUT_OF_RANGE',
      }),
    );

    expect(result.stepBadge).toMatchObject({
      passed: 2,
      total: 3,
      tone: 'amber',
    });
    expect(result.faceBadge).toMatchObject({
      key: 'FACE_MATCHED',
      labelParams: { score: 87 },
    });
    expect(result.noteBadges.map((b) => b.key)).toEqual(['OUT_OF_RANGE']);
  });

  it('renders multiple badges simultaneously for LATE + FIRST_TIME_AUTO_REGISTER + GPS_MISSING', () => {
    const result = computeAttendanceMethodBadges(
      makeRecord({
        status: 'late',
        confidence: 1.0,
        note: '[AUTO] LATE (+18m) | [FIRST_TIME_AUTO_REGISTER] | [WARNING] GPS_MISSING',
      }),
    );

    expect(result.stepBadge).toMatchObject({
      passed: 2,
      total: 3,
      tone: 'amber',
    });
    expect(result.faceBadge).toMatchObject({
      key: 'FIRST_TIME_AUTO_REGISTER',
      labelKey: 'faceAutoRegistered',
      tone: 'sky',
    });
    expect(result.noteBadges.map((b) => b.key)).toEqual([
      'GPS_MISSING',
      'LATE',
    ]);
    expect(result.noteBadges[1].labelParams).toEqual({ minutes: '18' });
  });

  it('does not confuse LATE_EXCEEDED with LATE and preserves multiple failure tags', () => {
    const result = computeAttendanceMethodBadges(
      makeRecord({
        status: 'absent',
        confidence: 0.93,
        note: '[AUTO] LATE_EXCEEDED (+35m > 30m) | OUT_OF_RANGE (142m)',
      }),
    );

    expect(result.stepBadge).toMatchObject({
      passed: 2,
      total: 3,
      tone: 'red',
    });
    expect(result.faceBadge).toMatchObject({
      key: 'FACE_MATCHED',
      labelParams: { score: 93 },
    });
    expect(result.noteBadges.map((b) => b.key)).toEqual([
      'OUT_OF_RANGE',
      'LATE_EXCEEDED',
    ]);
    expect(result.noteBadges[0]).toMatchObject({
      key: 'OUT_OF_RANGE',
      labelKey: 'reasonOutOfRangeWithDistance',
      labelParams: { distance: 142 },
    });
  });

  it('handles LOW_SIMILARITY with score and clickable photo action', () => {
    const result = computeAttendanceMethodBadges(
      makeRecord({
        status: 'pending',
        confidence: 0.48,
        note: '[AUTO] LOW_SIMILARITY | OUT_OF_RANGE (similarity: 0.4812)',
      }),
    );

    expect(result.stepBadge).toMatchObject({
      passed: 1,
      total: 3,
      tone: 'red',
    });
    expect(result.faceBadge).toBeNull();
    expect(result.noteBadges.map((b) => b.key)).toEqual([
      'LOW_SIMILARITY',
      'OUT_OF_RANGE',
    ]);
    expect(result.noteBadges[0]).toMatchObject({
      labelKey: 'reasonLowSimilarityWithScore',
      labelParams: { score: 48 },
      actionType: 'photo',
    });
  });

  it('handles PENDING_FACE_REVIEW, FACE_APPROVED, and FACE_REJECTED', () => {
    const pending = computeAttendanceMethodBadges(
      makeRecord({ status: 'present', note: '[AUTO] PENDING_FACE_REVIEW' }),
    );
    expect(pending.stepBadge).toMatchObject({ passed: 2, total: 3, tone: 'amber' });
    expect(pending.faceBadge).toMatchObject({
      key: 'PENDING_FACE_REVIEW',
      actionType: 'review',
    });

    const approved = computeAttendanceMethodBadges(
      makeRecord({ status: 'present', note: '[AUTO] FACE_APPROVED' }),
    );
    expect(approved.stepBadge).toMatchObject({ passed: 3, total: 3, tone: 'emerald' });
    expect(approved.faceBadge).toMatchObject({
      key: 'FACE_APPROVED',
      tone: 'emerald',
    });

    const rejected = computeAttendanceMethodBadges(
      makeRecord({ status: 'absent', note: '[AUTO] FACE_REJECTED' }),
    );
    expect(rejected.stepBadge).toMatchObject({ passed: 2, total: 3, tone: 'red' });
    expect(rejected.faceBadge).toMatchObject({
      key: 'FACE_REJECTED',
      tone: 'red',
    });
  });

  it('supports all remaining app error codes including IP_NOT_ALLOWED, FACE_IMAGE_MISSING, ROOM_NOT_FOUND, INVALID_COORDS, AI_ERROR, LOCKED_BY_MANUAL', () => {
    const ipFail = computeAttendanceMethodBadges(
      makeRecord({ status: 'pending', note: '[AUTO] IP_NOT_ALLOWED: 1.2.3.4' }),
    );
    expect(ipFail.stepBadge).toMatchObject({ passed: 0, total: 3, tone: 'red' });
    expect(ipFail.faceBadge).toBeNull();
    expect(ipFail.noteBadges.map((b) => b.key)).toEqual(['IP_NOT_ALLOWED']);

    const edgeCodes = computeAttendanceMethodBadges(
      makeRecord({
        status: 'pending',
        note: '[AUTO] FACE_IMAGE_MISSING | ROOM_NOT_FOUND | INVALID_COORDS | AI_ERROR | LOCKED_BY_MANUAL',
      }),
    );
    expect(edgeCodes.noteBadges.map((b) => b.key)).toEqual([
      'FACE_IMAGE_MISSING',
      'AI_ERROR',
      'ROOM_NOT_FOUND',
      'INVALID_COORDS',
      'LOCKED_BY_MANUAL',
    ]);
  });

  it('uses backend verificationSummary when provided and reflects disabled session layers', () => {
    const result = computeAttendanceMethodBadges(
      makeRecord({
        status: 'present',
        verificationSummary: {
          passedSteps: 2,
          totalSteps: 2,
          layers: { network: 'passed', gps: 'skipped', face: 'passed' },
          faceStatus: 'matched',
          faceSimilarity: 0.94,
          gpsReason: null,
          failureReason: null,
        },
      }),
      {
        networkValidationEnabled: true,
        gpsValidationEnabled: false,
        faceValidationEnabled: true,
      },
    );

    expect(result.stepBadge).toMatchObject({
      passed: 2,
      total: 2,
      tone: 'emerald',
    });
    expect(result.faceBadge).toMatchObject({
      key: 'FACE_MATCHED',
      labelParams: { score: 94 },
    });
    expect(result.gpsBadge).toMatchObject({
      key: 'GPS_SKIPPED',
      labelKey: 'gpsSkipped',
      tone: 'slate',
    });
  });

  it('renders green GPS distance badge when passed and distance is included on OUT_OF_RANGE', () => {
    const inRange = computeAttendanceMethodBadges(
      makeRecord({
        status: 'present',
        verificationSummary: {
          passedSteps: 3,
          totalSteps: 3,
          layers: { network: 'passed', gps: 'passed', face: 'passed' },
          faceStatus: 'matched',
          faceSimilarity: 0.94,
          gpsReason: null,
          gpsDistanceMetres: 18.4,
          failureReason: null,
        },
      }),
    );

    expect(inRange.gpsBadge).toMatchObject({
      key: 'GPS_WITHIN_RANGE',
      labelKey: 'gpsWithDistance',
      labelParams: { distance: 18 },
      tone: 'emerald',
      icon: 'map_pin',
    });
    expect(inRange.noteBadges).toEqual([]);

    const outOfRange = computeAttendanceMethodBadges(
      makeRecord({
        status: 'present',
        note: '[AUTO] [WARNING] OUT_OF_RANGE',
        verificationSummary: {
          passedSteps: 2,
          totalSteps: 3,
          layers: { network: 'passed', gps: 'warning', face: 'passed' },
          faceStatus: 'matched',
          faceSimilarity: 0.88,
          gpsReason: 'OUT_OF_RANGE',
          gpsDistanceMetres: 142.3,
          failureReason: null,
        },
      }),
    );

    expect(outOfRange.gpsBadge).toBeNull();
    expect(outOfRange.noteBadges).toMatchObject([
      {
        key: 'OUT_OF_RANGE',
        labelKey: 'reasonOutOfRangeWithDistance',
        labelParams: { distance: 142 },
        tone: 'orange',
      },
    ]);
  });

  it('detects pending face review records, keeps step badge amber, and sorts them to the top', () => {
    const pendingRec = makeRecord({
      studentId: 's-pending',
      mssv: 'SV003',
      status: 'pending',
      note: '[AUTO] PENDING_FACE_REVIEW',
    });
    const normalPresent = makeRecord({
      studentId: 's-present',
      mssv: 'SV001',
      status: 'present',
      note: null,
    });
    const approvedRec = makeRecord({
      studentId: 's-approved',
      mssv: 'SV002',
      status: 'present',
      note: '[AUTO] FACE_APPROVED',
    });

    expect(isPendingFaceReviewRecord(pendingRec)).toBe(true);
    expect(isPendingFaceReviewRecord(normalPresent)).toBe(false);
    expect(isPendingFaceReviewRecord(approvedRec)).toBe(false);

    const pendingBadges = computeAttendanceMethodBadges(pendingRec);
    expect(pendingBadges.stepBadge).toMatchObject({
      passed: 2,
      total: 3,
      tone: 'amber',
    });

    const sorted = sortStudentsWithPendingReviewFirst([
      normalPresent,
      approvedRec,
      pendingRec,
    ]);
    expect(sorted.map((r) => r.studentId)).toEqual([
      's-pending',
      's-present',
      's-approved',
    ]);
  });
});

describe('stale verification notes', () => {
  const summary = {
    passedSteps: 3, totalSteps: 3,
    layers: { network: 'passed', gps: 'passed', face: 'passed' },
    faceStatus: 'matched', faceSimilarity: 0.75,
    gpsReason: null, failureReason: null,
  } as const;

  it.each([
    'LOW_SIMILARITY', 'FACE_RECOGNITION_BELOW_THRESHOLD',
    'MASK_DETECTED', 'IP_NOT_ALLOWED', 'OUT_OF_RANGE', 'GPS_MISSING',
  ])('ignores stale %s after a successful retry', (code) => {
    const result = computeAttendanceMethodBadges(makeRecord({
      note: code, verificationSummary: summary,
    }));
    expect(result.faceBadge?.key).toBe('FACE_MATCHED');
    expect(result.noteBadges).toEqual([]);
  });

  it('does not reopen review from a stale note after approval', () => {
    const record = makeRecord({
      note: 'PENDING_FACE_REVIEW | LOW_SIMILARITY',
      verificationSummary: { ...summary, faceStatus: 'approved' },
    });
    expect(isPendingFaceReviewRecord(record)).toBe(false);
    expect(computeAttendanceMethodBadges(record).noteBadges).toEqual([]);
  });


  it('keeps exports consistent with the displayed badges', () => {
    const exported = formatAttendanceRecordForExport(makeRecord({
      note: 'LOW_SIMILARITY | OUT_OF_RANGE | LATE (+18m)',
      verificationSummary: summary,
    }), undefined, (key) => key);
    expect(exported.badgesSummary).toBe('faceMatchedWithScore • gpsPassed');
    expect(exported.statusLabel).toBe('present');
  });

  it.each(['approved', 'pending_review', 'rejected', 'auto_registered', 'skipped'] as const)(
    'does not show old face failures for %s',
    (faceStatus) => {
      const result = computeAttendanceMethodBadges(makeRecord({
        note: 'LOW_SIMILARITY | MASK_DETECTED',
        verificationSummary: { ...summary, faceStatus },
      }));
      expect(result.noteBadges).toEqual([]);
    },
  );

  it('suppresses failures for disabled legacy verification layers', () => {
    const result = computeAttendanceMethodBadges(makeRecord({
      note: 'LOW_SIMILARITY | GPS_MISSING',
    }), {
      networkValidationEnabled: true,
      gpsValidationEnabled: false,
      faceValidationEnabled: false,
    });
    expect(result.noteBadges).toEqual([]);
    expect(result.stepBadge?.passed).toBe(1);
  });

  it('uses the current failure reason instead of a previous failure', () => {
    const result = computeAttendanceMethodBadges(makeRecord({
      status: 'pending', note: 'MASK_DETECTED',
      verificationSummary: {
        ...summary, passedSteps: 2,
        layers: { ...summary.layers, face: 'failed' },
        faceStatus: 'failed', failureReason: 'LOW_SIMILARITY',
      },
    }));
    expect(result.noteBadges.map(b => b.key)).toEqual(['LOW_SIMILARITY']);
  });
});

describe('filterActiveFaceReviewQueue', () => {
  it('drops manually overridden records even when historical PENDING_FACE_REVIEW remains', () => {
    const queue = [
      { attendanceId: 'att-manual', studentId: 'stu-manual' },
      { attendanceId: 'att-pending', studentId: 'stu-pending' },
      { attendanceId: 'att-approved', studentId: 'stu-approved' },
      { attendanceId: 'att-new-sse', studentId: 'stu-new-sse' },
      { attendanceId: 'att-unloaded', studentId: 'stu-unloaded' },
    ];

    const records = [
      makeRecord({
        attendanceId: 'att-manual',
        studentId: 'stu-manual',
        status: 'present',
        checkInMethod: 'MANUAL',
        note: '[AUTO] PENDING_FACE_REVIEW',
        verificationSummary: {
          passedSteps: 2,
          totalSteps: 3,
          layers: { network: 'passed', gps: 'passed', face: 'pending_review' },
          faceStatus: 'pending_review',
          faceSimilarity: null,
          gpsReason: null,
          failureReason: null,
        },
      }),
      makeRecord({
        attendanceId: 'att-pending',
        studentId: 'stu-pending',
        status: 'pending',
        checkInMethod: 'SELF_CHECKIN',
        note: '[AUTO] PENDING_FACE_REVIEW',
        verificationSummary: {
          passedSteps: 2,
          totalSteps: 3,
          layers: { network: 'passed', gps: 'passed', face: 'pending_review' },
          faceStatus: 'pending_review',
          faceSimilarity: null,
          gpsReason: null,
          failureReason: null,
        },
      }),
      makeRecord({
        attendanceId: 'att-approved',
        studentId: 'stu-approved',
        status: 'present',
        checkInMethod: 'SELF_CHECKIN',
        note: '[AUTO] FACE_APPROVED',
        verificationSummary: {
          passedSteps: 3,
          totalSteps: 3,
          layers: { network: 'passed', gps: 'passed', face: 'passed' },
          faceStatus: 'approved',
          faceSimilarity: null,
          gpsReason: null,
          failureReason: null,
        },
      }),
      makeRecord({
        attendanceId: 'att-new-sse',
        studentId: 'stu-new-sse',
        status: 'pending',
        checkInMethod: 'SELF_CHECKIN',
        note: '[AUTO] PENDING_FACE_REVIEW',
        verificationSummary: {
          passedSteps: 2,
          totalSteps: 3,
          layers: { network: 'passed', gps: 'passed', face: 'failed' },
          faceStatus: 'failed',
          faceSimilarity: null,
          gpsReason: null,
          failureReason: 'LOW_SIMILARITY',
        },
      }),
    ];

    expect(
      filterActiveFaceReviewQueue(queue, records).map((item) => item.attendanceId),
    ).toEqual(['att-pending', 'att-new-sse', 'att-unloaded']);
  });
});
