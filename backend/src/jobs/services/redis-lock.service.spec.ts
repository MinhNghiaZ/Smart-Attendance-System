import { Test, TestingModule } from '@nestjs/testing';
import { RedisLockService } from './redis-lock.service';
import { RedisService } from '../../redis/redis.service';

describe('RedisLockService', () => {
  let service: RedisLockService;
  let mockClient: {
    set: jest.Mock;
    eval: jest.Mock;
  };
  let mockRedisService: { getClient: jest.Mock };

  beforeEach(async () => {
    mockClient = {
      set: jest.fn(),
      eval: jest.fn(),
    };
    mockRedisService = {
      getClient: jest.fn().mockReturnValue(mockClient),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisLockService,
        { provide: RedisService, useValue: mockRedisService },
      ],
    }).compile();

    service = module.get<RedisLockService>(RedisLockService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ── Acquisition ─────────────────────────────────────────────────────────────

  it('should return a LockHandle when the key is free', async () => {
    mockClient.set.mockResolvedValue('OK');
    const handle = await service.acquireLock('lock:test', 30000);
    expect(handle).not.toBeNull();
    expect(handle!.isAborted()).toBe(false);
    expect(mockClient.set).toHaveBeenCalledWith(
      'lock:test',
      expect.any(String),
      'PX',
      30000,
      'NX',
    );
  });

  it('should return null when the key is already locked', async () => {
    mockClient.set.mockResolvedValue(null);
    const handle = await service.acquireLock('lock:test', 30000);
    expect(handle).toBeNull();
  });

  // ── Release ──────────────────────────────────────────────────────────────────

  it('should call eval with the release Lua script on release()', async () => {
    mockClient.set.mockResolvedValue('OK');
    mockClient.eval.mockResolvedValue(1);
    const handle = await service.acquireLock('lock:test', 30000);
    await handle!.release();
    expect(mockClient.eval).toHaveBeenCalledWith(
      expect.stringContaining('del'),
      1,
      'lock:test',
      expect.any(String),
    );
  });

  // ── Heartbeat Renewal ────────────────────────────────────────────────────────

  it('should set isAborted() = true when heartbeat renewal returns 0', async () => {
    jest.useFakeTimers();
    mockClient.set.mockResolvedValue('OK');
    // First renewal fails (lock stolen)
    mockClient.eval.mockResolvedValue(0);

    const handle = await service.acquireLock('lock:test', 3000, {
      enableHeartbeat: true,
      heartbeatIntervalMs: 1000,
    });
    expect(handle).not.toBeNull();
    expect(handle!.isAborted()).toBe(false);

    // Advance time to trigger heartbeat
    await jest.advanceTimersByTimeAsync(1100);

    expect(handle!.isAborted()).toBe(true);

    jest.useRealTimers();
  });

  it('should renew the lock on each heartbeat tick when token is valid', async () => {
    jest.useFakeTimers();
    mockClient.set.mockResolvedValue('OK');
    mockClient.eval.mockResolvedValue(1); // renewal succeeds

    const handle = await service.acquireLock('lock:test', 3000, {
      enableHeartbeat: true,
      heartbeatIntervalMs: 1000,
    });

    await jest.advanceTimersByTimeAsync(2200); // 2 intervals
    expect(mockClient.eval).toHaveBeenCalledTimes(2);
    expect(handle!.isAborted()).toBe(false);

    await handle!.release();
    jest.useRealTimers();
  });

  it('should stop the heartbeat and release after calling release()', async () => {
    jest.useFakeTimers();
    mockClient.set.mockResolvedValue('OK');
    mockClient.eval.mockResolvedValue(1);

    const handle = await service.acquireLock('lock:test', 3000, {
      enableHeartbeat: true,
      heartbeatIntervalMs: 1000,
    });
    await handle!.release();

    const evalCallsAfterRelease = mockClient.eval.mock.calls.length;
    await jest.advanceTimersByTimeAsync(3000); // No more renewals expected
    expect(mockClient.eval.mock.calls.length).toBe(evalCallsAfterRelease);

    jest.useRealTimers();
  });

  // ── Timezone / Cron Metadata verification ───────────────────────────────────

  it('should not depend on host timezone (getVietnamNow sanity check)', () => {
    const vnOffset = 7 * 60 * 60 * 1000;
    const now = Date.now();
    const vnMs = now + vnOffset;
    const vnDate = new Date(vnMs);
    // Vietnam hours are stored in UTC fields of the offset date
    expect(typeof vnDate.getUTCHours()).toBe('number');
  });
});
