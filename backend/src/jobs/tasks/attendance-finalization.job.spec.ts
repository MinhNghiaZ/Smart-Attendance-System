import { AttendanceFinalizationJob } from './attendance-finalization.job';
import { PrismaService } from '../../database/prisma.service';
import { RedisLockService } from '../services/redis-lock.service';

interface TransactionMock {
  classSession: { findUnique: jest.Mock };
  enrollment: { findMany: jest.Mock };
  attendance: { createMany: jest.Mock; updateMany: jest.Mock };
  auditLog: { create: jest.Mock };
}

describe('AttendanceFinalizationJob', () => {
  const session = {
    sessionId: 'session-1',
    sessionDate: new Date('2026-11-18T00:00:00Z'),
    sessionStatus: 'ongoing',
    maxLateMinutes: null,
    schedule: {
      sectionId: 'section-1',
      startTime: new Date('1970-01-01T07:30:00Z'),
      section: { maxLateMinutes: null },
    },
  };
  const pending = {
    attendanceId: 'att-1',
    status: 'pending',
    checkInMethod: 'SELF_CHECKIN',
    checkedInAt: new Date('2026-11-18T00:45:00Z'),
    updatedAt: new Date('2026-11-18T00:46:00Z'),
    note: '[AUTO] MASK_DETECTED',
    verificationSummary: { faceStatus: 'failed' },
  };
  let prisma: {
    classSession: { findMany: jest.Mock };
    $transaction: jest.Mock;
    auditLog: { create: jest.Mock };
  };
  let tx: TransactionMock;
  let lock: { isAborted: jest.Mock; release: jest.Mock };
  let locks: { acquireLock: jest.Mock };
  let job: AttendanceFinalizationJob;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-18T01:01:00Z'));
    tx = {
      classSession: { findUnique: jest.fn().mockResolvedValue(session) },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([
          { enrollmentId: 'missing', createdAt: null, attendances: [] },
          { enrollmentId: 'failed', createdAt: null, attendances: [pending] },
        ]),
      },
      attendance: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    prisma = {
      classSession: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ sessionId: 'session-1' }])
          .mockResolvedValue([]),
      },
      $transaction: jest.fn(
        (fn: (transaction: TransactionMock) => Promise<void>) => fn(tx),
      ),
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    lock = {
      isAborted: jest.fn().mockReturnValue(false),
      release: jest.fn().mockResolvedValue(undefined),
    };
    locks = { acquireLock: jest.fn().mockResolvedValue(lock) };
    job = new AttendanceFinalizationJob(
      prisma as unknown as PrismaService,
      locks as unknown as RedisLockService,
    );
  });

  afterEach(() => jest.useRealTimers());

  it('creates absent for missing attendance and conditionally finalizes pending with a tag', async () => {
    await job.handleFinalization();
    expect(tx.attendance.createMany).toHaveBeenCalledWith({
      data: [
        {
          enrollmentId: 'missing',
          sessionId: 'session-1',
          status: 'absent',
          note: '[AUTO] CHECKIN_EXPIRED',
        },
      ],
      skipDuplicates: true,
    });
    expect(tx.attendance.updateMany).toHaveBeenCalledWith({
      where: {
        attendanceId: 'att-1',
        status: 'pending',
        checkInMethod: 'SELF_CHECKIN',
        note: pending.note,
        updatedAt: pending.updatedAt,
        checkedInAt: pending.checkedInAt,
      },
      data: {
        status: 'absent',
        note: '[AUTO] MASK_DETECTED | CHECKIN_EXPIRED',
        updatedAt: new Date('2026-11-18T01:01:00Z'),
      },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: 'Serializable' }),
    );
    expect(tx.auditLog.create).toHaveBeenCalled();
    expect(lock.release).toHaveBeenCalled();
  });

  it.each(['cancelled', 'not-yet-expired', 'deleted'])(
    'rechecks the session before writing: %s',
    async (scenario) => {
      tx.classSession.findUnique.mockResolvedValue(
        scenario === 'deleted'
          ? null
          : {
              ...session,
              ...(scenario === 'cancelled'
                ? { sessionStatus: 'cancelled' }
                : { maxLateMinutes: 60 }),
            },
      );
      await job.handleFinalization();
      expect(tx.enrollment.findMany).not.toHaveBeenCalled();
      expect(tx.attendance.createMany).not.toHaveBeenCalled();
    },
  );

  it('preserves finalized, manual, pending-review and recently submitted records', async () => {
    tx.enrollment.findMany.mockResolvedValue([
      ...['present', 'late', 'excused', 'absent'].map((status) => ({
        enrollmentId: status,
        createdAt: null,
        attendances: [{ ...pending, status }],
      })),
      {
        enrollmentId: 'manual',
        createdAt: null,
        attendances: [{ ...pending, checkInMethod: 'MANUAL' }],
      },
      {
        enrollmentId: 'review',
        createdAt: null,
        attendances: [
          { ...pending, verificationSummary: { faceStatus: 'pending_review' } },
        ],
      },
      {
        enrollmentId: 'active',
        createdAt: null,
        attendances: [{ ...pending, checkedInAt: new Date() }],
      },
      { enrollmentId: 'joined-later', createdAt: new Date(), attendances: [] },
    ]);
    await job.handleFinalization();
    expect(tx.attendance.createMany).not.toHaveBeenCalled();
    expect(tx.attendance.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not overwrite a concurrent update or emit a success audit for zero changes', async () => {
    tx.enrollment.findMany.mockResolvedValue([
      { enrollmentId: 'failed', createdAt: null, attendances: [pending] },
    ]);
    tx.attendance.updateMany.mockResolvedValue({ count: 0 });
    await job.handleFinalization();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('is idempotent once records have been finalized', async () => {
    tx.enrollment.findMany.mockResolvedValue([
      {
        enrollmentId: 'done',
        createdAt: null,
        attendances: [
          { ...pending, status: 'absent', note: '[AUTO] CHECKIN_EXPIRED' },
        ],
      },
    ]);
    await job.handleFinalization();
    expect(tx.attendance.updateMany).not.toHaveBeenCalled();
    expect(tx.attendance.createMany).not.toHaveBeenCalled();
  });

  it('skips when another instance owns the lock', async () => {
    locks.acquireLock.mockResolvedValue(null);
    await job.handleFinalization();
    expect(prisma.classSession.findMany).not.toHaveBeenCalled();
  });

  it('stops when the heartbeat loses the lock', async () => {
    lock.isAborted.mockReturnValue(true);
    await job.handleFinalization();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(lock.release).toHaveBeenCalled();
  });

  it('continues other sessions after a transaction failure and releases the lock', async () => {
    prisma.classSession.findMany
      .mockReset()
      .mockResolvedValueOnce([{ sessionId: 'bad' }, { sessionId: 'session-1' }])
      .mockResolvedValue([]);
    prisma.$transaction.mockRejectedValueOnce(
      new Error('serialization conflict'),
    );
    await job.handleFinalization();
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: null,
        actionType: 'ATTENDANCE_AUTO_FINALIZED',
        status: 'failed',
        failureReason: 'serialization conflict',
        payloadDetails: { sessionId: 'bad' },
      },
    });
    expect(lock.release).toHaveBeenCalled();
  });
});
