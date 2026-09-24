import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { type SectionScheduleGetPayload } from '../../generated/prisma/models/SectionSchedule';
import { PrismaService } from '../../database/prisma.service';
import { RedisLockService } from '../services/redis-lock.service';
import { getVietnamTodayStr } from '../../common/utils/session-status.util';

/** Full Prisma payload for a SectionSchedule including section + semester. */
type ScheduleWithRelations = SectionScheduleGetPayload<{
  include: { section: { include: { semester: true } } };
}>;

const LOCK_KEY = 'lock:cron:session-generation';
const LOCK_TTL_MS = 60_000; // 60 seconds — single-pass operation

/**
 * Maps the DayOfWeek enum string values to JavaScript Date.getUTCDay() indices.
 * Uses UTC day because Prisma @db.Date values are stored as UTC midnight.
 * getUTCDay() matches the UTC date, not the local timezone day.
 */
const DAY_OF_WEEK_MAP: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

/**
 * SessionGenerationJob — Job 1
 *
 * Runs daily at 02:00 AM Vietnam time (Asia/Ho_Chi_Minh).
 *
 * For every SectionSchedule belonging to an active or upcoming semester,
 * generates the complete set of ClassSession rows for the semester date range.
 *
 * Idempotency:
 *   - Filters out already-created dates before insertion.
 *   - Uses createMany({ skipDuplicates: true }) as a second line of defence.
 *   - The DB unique constraint (schedule_id, session_date) prevents duplicates.
 *
 * Transaction scope:
 *   - One Prisma transaction per schedule. A failure in one schedule does not
 *     roll back sessions generated for previously processed schedules.
 */
@Injectable()
export class SessionGenerationJob {
  private readonly logger = new Logger(SessionGenerationJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisLock: RedisLockService,
    private readonly configService: ConfigService,
  ) {}

  @Cron('0 2 * * *', {
    name: 'job:session-generation',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  async handleGeneration(): Promise<void> {
    const startMs = Date.now();
    const totalCreated = 0;
    let totalSchedules = 0;
    let totalFailed = 0;

    const lock = await this.redisLock.acquireLock(LOCK_KEY, LOCK_TTL_MS);
    if (!lock) {
      this.logger.log(
        'Session generation skipped: lock already held by another instance.',
      );
      return;
    }

    try {
      const todayStr = getVietnamTodayStr();

      // Fetch all schedules for active/upcoming semesters.
      // semesterEndDate >= today captures:
      //   - currently active semesters (isActive=true)
      //   - upcoming semesters (not yet started but not yet ended)
      // This is robust against cases where isActive was not updated correctly.
      const schedules: ScheduleWithRelations[] =
        await this.prisma.sectionSchedule.findMany({
          where: {
            section: {
              semester: {
                semesterEndDate: { gte: new Date(todayStr) },
              },
            },
          },
          include: {
            section: {
              include: { semester: true },
            },
          },
        });

      this.logger.log(
        `Session generation: found ${schedules.length} schedule(s) to process.`,
      );

      for (const schedule of schedules) {
        totalSchedules++;
        try {
          await this.processSchedule(schedule);
          // Count is accumulated inside processSchedule but returned here
        } catch (err) {
          totalFailed++;
          this.logger.error(
            `Failed to generate sessions for schedule ${schedule.scheduleId}: ${(err as Error).message}`,
          );
        }
      }

      // Audit: session-level counts need an extra pass; accumulate in processSchedule instead
      await this.prisma.auditLog.create({
        data: {
          actorId: null,
          actionType: 'CLASS_SESSION_AUTO_GENERATE',
          status: totalFailed === 0 ? 'success' : 'partial_failure',
          payloadDetails: {
            scannedSchedules: totalSchedules,
            failedSchedules: totalFailed,
            executionDurationMs: Date.now() - startMs,
          },
        },
      });

      this.logger.log(
        `Session generation complete. Schedules=${totalSchedules}, failed=${totalFailed}, ` +
          `duration=${Date.now() - startMs}ms`,
      );
    } catch (err) {
      this.logger.error(
        `Session generation job crashed: ${(err as Error).message}`,
        (err as Error).stack,
      );
      await this.prisma.auditLog
        .create({
          data: {
            actorId: null,
            actionType: 'CLASS_SESSION_AUTO_GENERATE',
            status: 'failed',
            failureReason: (err as Error).message,
            payloadDetails: {
              scannedSchedules: totalSchedules,
              failedSchedules: totalFailed,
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

  // ── Private helpers ─────────────────────────────────────────────────────────

  private async processSchedule(
    schedule: ScheduleWithRelations,
  ): Promise<void> {
    const { semester } = schedule.section;
    const targetDayIndex = DAY_OF_WEEK_MAP[schedule.dayOfWeek];
    if (targetDayIndex === undefined) {
      this.logger.warn(
        `Schedule ${schedule.scheduleId}: unknown dayOfWeek "${schedule.dayOfWeek}". Skipping.`,
      );
      return;
    }

    // Effective date window bounded by both schedule and semester dates
    const effectiveStart = new Date(
      Math.max(
        schedule.startDate.getTime(),
        semester.semesterStartDate.getTime(),
      ),
    );
    const effectiveEnd = new Date(
      Math.min(schedule.endDate.getTime(), semester.semesterEndDate.getTime()),
    );

    if (effectiveStart > effectiveEnd) return; // Date range is empty

    // Walk forward from effectiveStart to the first matching weekday
    const cursor = new Date(effectiveStart);
    while (cursor.getUTCDay() !== targetDayIndex) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    // Collect all candidate dates
    const candidateDates: Date[] = [];
    while (cursor <= effectiveEnd) {
      candidateDates.push(new Date(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 7);
    }

    if (candidateDates.length === 0) return;

    // Per-schedule transaction: query existing dates, then insert missing ones
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.classSession.findMany({
        where: {
          scheduleId: schedule.scheduleId,
          sessionDate: { in: candidateDates },
        },
        select: { sessionDate: true },
      });

      const existingSet = new Set(
        existing.map((s) => s.sessionDate.toISOString().slice(0, 10)),
      );

      const newSessions = candidateDates
        .filter((d) => !existingSet.has(d.toISOString().slice(0, 10)))
        .map((d) => ({
          scheduleId: schedule.scheduleId,
          sessionDate: d,
          sessionStatus: 'scheduled' as const,
          networkValidationEnabled: true,
          gpsValidationEnabled: true,
          faceValidationEnabled: true,
        }));

      if (newSessions.length === 0) return;

      const result = await tx.classSession.createMany({
        data: newSessions as any,
        skipDuplicates: true,
      });

      this.logger.log(
        `Schedule ${schedule.scheduleId}: created ${result.count} new session(s) ` +
          `(${candidateDates.length} candidate dates, ${existingSet.size} already existed).`,
      );
    });
  }
}
