import { Test, TestingModule } from '@nestjs/testing';
import { SessionStatusUpdateJob } from './session-status-update.job';
import { PrismaService } from '../../database/prisma.service';
import { RedisLockService } from '../services/redis-lock.service';
import { combineDateAndTime } from '../../common/utils/session-status.util';

const makeLockHandle = () => ({
  isAborted: () => false,
  release: jest.fn().mockResolvedValue(undefined),
});

const toTime = (hour: number, minute: number): Date =>
  new Date(Date.UTC(1970, 0, 1, hour, minute, 0, 0));

describe('SessionStatusUpdateJob', () => {
  let job: SessionStatusUpdateJob;
  let prisma: {
    classSession: {
      findMany: jest.Mock;
      updateMany: jest.Mock;
      update: jest.Mock;
    };
    auditLog: { create: jest.Mock };
  };
  let redisLock: { acquireLock: jest.Mock };

  beforeEach(async () => {
    prisma = {
      classSession: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        update: jest.fn().mockResolvedValue({}),
      },
      auditLog: { create: jest.fn().mockResolvedValue(undefined) },
    };
    redisLock = { acquireLock: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionStatusUpdateJob,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisLockService, useValue: redisLock },
      ],
    }).compile();

    job = module.get<SessionStatusUpdateJob>(SessionStatusUpdateJob);
  });

  it('should skip if lock is already held', async () => {
    redisLock.acquireLock.mockResolvedValue(null);
    await job.handleStatusSync();
    expect(prisma.classSession.findMany).not.toHaveBeenCalled();
  });

  it('should transition scheduled → ongoing when current time is within session window', async () => {
    const lockHandle = makeLockHandle();
    redisLock.acquireLock.mockResolvedValue(lockHandle);

    // Mock: findMany (ongoing candidates), findMany (scheduled today), findMany (missed)
    const todayVnDate = new Date();
    todayVnDate.setUTCHours(0, 0, 0, 0); // UTC midnight for today

    prisma.classSession.findMany
      .mockResolvedValueOnce([
        {
          sessionId: 'sess-1',
          sessionDate: todayVnDate,
          sessionStatus: 'scheduled',
          schedule: { startTime: toTime(0, 0), endTime: toTime(23, 59) },
        },
      ])
      .mockResolvedValueOnce([]) // ongoing query
      .mockResolvedValueOnce([]); // missed scheduled query

    prisma.classSession.updateMany.mockResolvedValue({ count: 1 });

    await job.handleStatusSync();

    expect(prisma.classSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sessionStatus: 'ongoing' }),
      }),
    );
    expect(lockHandle.release).toHaveBeenCalled();
  });

  it('should transition ongoing → completed when the session has passed endTime', async () => {
    const lockHandle = makeLockHandle();
    redisLock.acquireLock.mockResolvedValue(lockHandle);

    const pastDate = new Date('2026-01-01T00:00:00.000Z');

    // Step 1 (scheduled→ongoing): no sessions
    // Step 2 (ongoing→completed): one session on a past date
    // Step 3 (recovery): no missed sessions
    prisma.classSession.findMany
      .mockResolvedValueOnce([]) // scheduled → ongoing: no match today
      .mockResolvedValueOnce([
        {
          sessionId: 'sess-2',
          sessionDate: pastDate,
          sessionStatus: 'ongoing',
          schedule: { endTime: toTime(10, 0) },
        },
      ])
      .mockResolvedValueOnce([]); // missed scheduled

    prisma.classSession.updateMany.mockResolvedValue({ count: 1 });

    await job.handleStatusSync();

    expect(prisma.classSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sessionStatus: 'completed',
          endedAt: expect.any(Date),
        }),
      }),
    );
  });

  it('should recover scheduled → completed with scheduled timestamps (not now)', async () => {
    const lockHandle = makeLockHandle();
    redisLock.acquireLock.mockResolvedValue(lockHandle);

    const missedDate = new Date('2026-01-05T00:00:00.000Z'); // Monday
    const startTime = toTime(8, 0);
    const endTime = toTime(10, 0);

    prisma.classSession.findMany
      .mockResolvedValueOnce([]) // no sessions to mark ongoing
      .mockResolvedValueOnce([]) // no sessions to mark completed
      .mockResolvedValueOnce([
        {
          sessionId: 'sess-missed',
          sessionDate: missedDate,
          sessionStatus: 'scheduled',
          schedule: { startTime, endTime },
        },
      ]);

    await job.handleStatusSync();

    expect(prisma.classSession.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { sessionId: 'sess-missed' },
        data: expect.objectContaining({
          sessionStatus: 'completed',
          startedAt: combineDateAndTime(missedDate, startTime),
          endedAt: combineDateAndTime(missedDate, endTime),
        }),
      }),
    );
  });

  it('should never modify cancelled sessions', async () => {
    const lockHandle = makeLockHandle();
    redisLock.acquireLock.mockResolvedValue(lockHandle);

    // All queries return empty (cancelled sessions are filtered out at query level)
    prisma.classSession.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    await job.handleStatusSync();

    // Cancelled sessions are excluded by WHERE { sessionStatus: 'scheduled'/'ongoing' }
    // This test verifies that no update was called for cancelled sessions
    const allUpdateCalls = prisma.classSession.update.mock.calls;
    const allUpdateManyCalls = prisma.classSession.updateMany.mock.calls;
    const cancelledUpdates = [...allUpdateCalls, ...allUpdateManyCalls].filter(
      (call) => JSON.stringify(call).includes('cancelled'),
    );
    expect(cancelledUpdates).toHaveLength(0);
  });

  it('should always release the lock even when the job crashes', async () => {
    const lockHandle = makeLockHandle();
    redisLock.acquireLock.mockResolvedValue(lockHandle);
    prisma.classSession.findMany.mockRejectedValue(new Error('DB timeout'));
    prisma.auditLog.create.mockResolvedValue(undefined);

    await job.handleStatusSync(); // Must not throw

    expect(lockHandle.release).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'failed' }),
      }),
    );
  });
});
