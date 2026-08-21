import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';
import { randomUUID } from 'crypto';

/** Options for acquiring a distributed lock. */
export interface AcquireLockOptions {
  /** If true, starts a heartbeat timer that renews the lock before expiration. */
  enableHeartbeat?: boolean;
  /**
   * Interval (ms) between heartbeat renewals.
   * Defaults to ttlMs / 3 so the lock is renewed well before it expires.
   */
  heartbeatIntervalMs?: number;
}

/** Handle returned by a successful lock acquisition. */
export interface LockHandle {
  /** Returns true if the lock was lost or expired (heartbeat detected loss). */
  isAborted: () => boolean;
  /** Stops the heartbeat and releases the lock from Redis atomically. */
  release: () => Promise<void>;
}

/**
 * RedisLockService — distributed mutex using atomic Redis commands.
 *
 * ## Acquisition
 *   SET <key> <token> NX PX <ttlMs>
 *   Returns a LockHandle on success, null if the key is already locked.
 *
 * ## Heartbeat Renewal (for long-running jobs)
 *   Renews TTL every heartbeatIntervalMs using a Lua script that validates
 *   token ownership before calling PEXPIRE. If renewal fails (lock stolen or
 *   expired), the `isAborted()` flag is set so workers can halt gracefully.
 *
 * ## Release
 *   Lua script that checks token ownership before DEL — prevents a slow worker
 *   from releasing a lock that has already been acquired by another instance.
 */
@Injectable()
export class RedisLockService {
  private readonly logger = new Logger(RedisLockService.name);

  // Lua: renew TTL only if the token matches
  private readonly renewLua = `
    if redis.call("get", KEYS[1]) == ARGV[1] then
      return redis.call("pexpire", KEYS[1], ARGV[2])
    else
      return 0
    end
  `;

  // Lua: delete key only if the token matches
  private readonly releaseLua = `
    if redis.call("get", KEYS[1]) == ARGV[1] then
      return redis.call("del", KEYS[1])
    else
      return 0
    end
  `;

  constructor(private readonly redisService: RedisService) {}

  /**
   * Attempt to acquire a distributed lock.
   *
   * @param key    Redis key (e.g. `'lock:cron:session-generation'`).
   * @param ttlMs  Initial lock TTL in milliseconds.
   * @param opts   Optional heartbeat configuration.
   * @returns      LockHandle on success, or null if the lock is already held.
   */
  async acquireLock(
    key: string,
    ttlMs: number,
    opts: AcquireLockOptions = {},
  ): Promise<LockHandle | null> {
    const token = randomUUID();
    const client = this.redisService.getClient();

    // Atomic NX acquisition — ioredis v5 requires argument order: key, value, 'PX', ms, 'NX'
    const result = await client.set(key, token, 'PX', ttlMs, 'NX');
    if (result !== 'OK') {
      this.logger.debug(`Lock "${key}" already held — skipping.`);
      return null;
    }

    this.logger.debug(`Lock "${key}" acquired (token=${token}).`);

    let aborted = false;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

    if (opts.enableHeartbeat) {
      const interval = opts.heartbeatIntervalMs ?? Math.floor(ttlMs / 3);
      heartbeatTimer = setInterval(async () => {
        try {
          const renewed = await client.eval(
            this.renewLua,
            1,
            key,
            token,
            String(ttlMs),
          );
          if (renewed === 0) {
            this.logger.warn(
              `Lock "${key}" renewal failed — lock was lost. Aborting job.`,
            );
            aborted = true;
            clearInterval(heartbeatTimer!);
          } else {
            this.logger.debug(`Lock "${key}" renewed.`);
          }
        } catch (err) {
          this.logger.error(
            `Lock "${key}" heartbeat error: ${(err as Error).message}`,
          );
        }
      }, interval);
    }

    const handle: LockHandle = {
      isAborted: () => aborted,
      release: async () => {
        if (heartbeatTimer !== null) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        try {
          await client.eval(this.releaseLua, 1, key, token);
          this.logger.debug(`Lock "${key}" released.`);
        } catch (err) {
          this.logger.error(
            `Lock "${key}" release error: ${(err as Error).message}`,
          );
        }
      },
    };

    return handle;
  }
}
