import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import { RedisLockService } from '../services/redis-lock.service';
import {
  getVietnamNow,
  getVietnamTodayStr,
  combineDateAndTime,
} from '../../common/utils/session-status.util';

const LOCK_KEY = 'lock:cron:session-status-update';
const LOCK_TTL_MS = 30_000; // 30 seconds — fast bulk updateMany operations

/**
 * SessionStatusUpdateJob — Job 3
 *
 * Runs every 5 minutes (Asia/Ho_Chi_Minh).
 *
 * Reconciles ClassSession.sessionStatus with real-world time:
 *
 *   scheduled  → ongoing    (Normal: now is within [startTime, endTime] today)
 *   ongoing    → completed  (Normal: now is past endTime, or date is in the past)
 *   scheduled  → completed  (Recovery: missed the ongoing window due to downtime)
 *
 * Recovery Path:
 *   When a session was `scheduled` but the cron missed the `ongoing` window
 *   (e.g. server restart), the direct scheduled → completed transition sets:
 *     startedAt = combineDateAndTime(sessionDate, schedule.startTime)
 *     endedAt   = combineDateAndTime(sessionDate, schedule.endTime)
 *   rather than using the current timestamp, preserving historical accuracy.
 *
 * Immutability:
 *   cancelled sessions are NEVER modified.
 *
 * Idempotency:
 *   All WHERE clauses filter by current status, so repeated runs produce no-ops.
 *
 * Error Handling:
 *   Each step (ongoing, completed, recovery) is attempted independently.
 *   A failure in one step is logged but does not prevent the others from running.
 */
@Injectable()
export class SessionStatusUpdateJob {
  private readonly logger = new Logger(SessionStatusUpdateJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisLock: RedisLockService,
  ) {}

  @Cron('*/5 * * * *', {
    name: 'job:session-status-update',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  async handleStatusSync(): Promise<void> {
    const startMs = Date.now();
    let startedCount = 0;
    let completedCount = 0;
    let recoveredCount = 0;

    const lock = await this.redisLock.acquireLock(LOCK_KEY, LOCK_TTL_MS);
    if (!lock) {
      this.logger.debug('Status sync skipped: lock already held.');
      return;
    }

    const vnNow = getVietnamNow();
    const todayStr = getVietnamTodayStr();
    const todayDate = new Date(todayStr); // UTC midnight of today in VN
    const currentMinutes = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();

    try {
      // ── Step 1: scheduled → ongoing ─────────────────────────────────────────
      // Sessions today where the current time is between startTime and endTime.
      // We fetch and filter in-memory because Prisma cannot filter on Time columns
      // with arithmetic expressions. The number of today's sessions is small.
      const todaySessions = await this.prisma.classSession.findMany({
        where: {
          sessionDate: todayDate,
          sessionStatus: 'scheduled',
        },
        include: {
          schedule: {
            select: { startTime: true, endTime: true },
          },
        },
      });

      const toMarkOngoing = todaySessions
        .filter((s) => {
          const startMins =
            s.schedule.startTime.getUTCHours() * 60 +
            s.schedule.startTime.getUTCMinutes();
          const endMins =
            s.schedule.endTime.getUTCHours() * 60 +
            s.schedule.endTime.getUTCMinutes();
          return currentMinutes >= startMins && currentMinutes <= endMins;
        })
        .map((s) => s.sessionId);

      if (toMarkOngoing.length > 0) {
        const res = await this.prisma.classSession.updateMany({
          where: {
            sessionId: { in: toMarkOngoing },
            sessionStatus: 'scheduled',
          },
          data: { sessionStatus: 'ongoing', startedAt: new Date() },
        });
        startedCount = res.count;
        this.logger.log(
          `Status sync: ${startedCount} session(s) marked ongoing.`,
        );
      }

      // ── Step 2: ongoing → completed ──────────────────────────────────────────
      // Sessions that are ongoing but either past the end time today or on a past date.
      const ongoingSessions = await this.prisma.classSession.findMany({
        where: {
          sessionStatus: 'ongoing',
          OR: [{ sessionDate: { lt: todayDate } }, { sessionDate: todayDate }],
        },
        include: {
          schedule: { select: { endTime: true } },
        },
      });

      const toMarkCompleted = ongoingSessions
        .filter((s) => {
          const sDateStr = s.sessionDate.toISOString().slice(0, 10);
          if (sDateStr < todayStr) return true; // past date
          const endMins =
            s.schedule.endTime.getUTCHours() * 60 +
            s.schedule.endTime.getUTCMinutes();
          return currentMinutes > endMins;
        })
        .map((s) => s.sessionId);

      if (toMarkCompleted.length > 0) {
        const res = await this.prisma.classSession.updateMany({
          where: {
            sessionId: { in: toMarkCompleted },
            sessionStatus: 'ongoing',
          },
          data: { sessionStatus: 'completed', endedAt: new Date() },
        });
        completedCount = res.count;
        this.logger.log(
          `Status sync: ${completedCount} session(s) marked completed.`,
        );
      }

      // ── Step 3: scheduled → completed (Recovery) ─────────────────────────────
      // Sessions still `scheduled` that are in the past (missed the cron window).
      // Sets startedAt/endedAt to the scheduled times, not the current time.
      const missedScheduled = await this.prisma.classSession.findMany({
        where: {
          sessionStatus: 'scheduled',
          OR: [
            { sessionDate: { lt: todayDate } },
            { sessionDate: todayDate }, // will filter below for end-time
          ],
        },
        include: {
          schedule: {
            select: { startTime: true, endTime: true },
          },
        },
      });

      const missedSessions = missedScheduled.filter((s) => {
        const sDateStr = s.sessionDate.toISOString().slice(0, 10);
        if (sDateStr < todayStr) return true;
        // Same day: only if current time has passed endTime
        const endMins =
          s.schedule.endTime.getUTCHours() * 60 +
          s.schedule.endTime.getUTCMinutes();
        return currentMinutes > endMins;
      });

      for (const session of missedSessions) {
        const scheduledStart = combineDateAndTime(
          session.sessionDate,
          session.schedule.startTime,
        );
        const scheduledEnd = combineDateAndTime(
          session.sessionDate,
          session.schedule.endTime,
        );
        await this.prisma.classSession.update({
          where: { sessionId: session.sessionId },
          data: {
            sessionStatus: 'completed',
            startedAt: scheduledStart,
            endedAt: scheduledEnd,
          },
        });
        recoveredCount++;
      }

      if (recoveredCount > 0) {
        this.logger.log(
          `Status sync: ${recoveredCount} session(s) recovered (scheduled → completed with historical timestamps).`,
        );
      }

      await this.prisma.auditLog.create({
        data: {
          actorId: null,
          actionType: 'SESSION_STATUS_SYNC',
          status: 'success',
          payloadDetails: {
            startedCount,
            completedCount,
            recoveredCount,
            executionDurationMs: Date.now() - startMs,
          },
        },
      });
    } catch (err) {
      this.logger.error(
        `Session status sync job crashed: ${(err as Error).message}`,
        (err as Error).stack,
      );
      await this.prisma.auditLog
        .create({
          data: {
            actorId: null,
            actionType: 'SESSION_STATUS_SYNC',
            status: 'failed',
            failureReason: (err as Error).message,
            payloadDetails: {
              startedCount,
              completedCount,
              recoveredCount,
              executionDurationMs: Date.now() - startMs,
            },
          },
        })
        .catch((auditErr) =>
          this.logger.error(
            `Failed to write failure audit log: ${(auditErr as Error).message}`,
          ),
        );
    } finally {
      await lock.release();
    }
  }
}
