import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { RedisLockService } from '../services/redis-lock.service';
import { AttendanceStorageService } from '../../attendance/services/attendance-storage.service';
import { getVietnamTodayStr } from '../../common/utils/session-status.util';

const LOCK_KEY = 'lock:cron:attendance-image-cleanup';
const LOCK_TTL_MS = 30_000; // Initial TTL; renewed by heartbeat every 10s
const HEARTBEAT_INTERVAL_MS = 10_000;
const BATCH_SIZE = 500;
const PURGED_TOMBSTONE = '[PURGED_BY_RETENTION_POLICY]';

/**
 * AttendanceImageCleanupJob — Job 2
 *
 * Runs weekly on Sunday at 03:00 AM Vietnam time (Asia/Ho_Chi_Minh).
 *
 * Scans AttendanceDetail rows belonging to closed semesters
 * (semesterEndDate < cutoffDate AND isActive = false) and:
 *   1. Deletes the physical AES-256-GCM encrypted check-in photo from disk.
 *   2. Updates imagePath to '[PURGED_BY_RETENTION_POLICY]' in the database,
 *      preserving all other statistical fields (confidence, recognitionResult, etc.).
 *
 * Grace Period:
 *   The effective cutoff date is `today - CRON_IMAGE_RETENTION_GRACE_DAYS` days.
 *   This allows configuring a dispute window after semester end before purging.
 *   Default: 0 (immediate purge when semester ends).
 *
 * Backlog Drain:
 *   Processes records in batches of BATCH_SIZE (500) in a while-loop until
 *   no more eligible records remain. This prevents weekly backlog accumulation.
 *   The Redis lock is renewed by a heartbeat timer so it never expires mid-run.
 *
 * Idempotency:
 *   - Already-purged rows have imagePath starting with '[PURGED' and are excluded.
 *   - File deletion is safe when files are already missing (ENOENT handled by
 *     AttendanceStorageService.deleteAttendancePhoto).
 *
 * Isolation:
 *   - NEVER touches student_profile.encrypted_image_path (storage/biometrics/).
 *
 * Error Handling:
 *   - Individual file deletion failures are logged and skipped (batch continues).
 *   - A failure AuditLog is written with partial counts if the job crashes.
 */
@Injectable()
export class AttendanceImageCleanupJob {
  private readonly logger = new Logger(AttendanceImageCleanupJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisLock: RedisLockService,
    private readonly attendanceStorage: AttendanceStorageService,
    private readonly configService: ConfigService,
  ) {}

  @Cron('0 3 * * 0', {
    name: 'job:attendance-image-cleanup',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  async handleCleanup(): Promise<void> {
    const startMs = Date.now();
    let totalDeleted = 0;
    let totalFailed = 0;

    const lock = await this.redisLock.acquireLock(LOCK_KEY, LOCK_TTL_MS, {
      enableHeartbeat: true,
      heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
    });
    if (!lock) {
      this.logger.log(
        'Image cleanup skipped: lock already held by another instance.',
      );
      return;
    }

    // Compute cutoffDate from Vietnam today midnight (UTC-normalized date-only).
    // semesterEndDate is @db.Date — using UTC midnight prevents sub-day comparisons.
    const todayStr = getVietnamTodayStr();
    const [yyyy, mm, dd] = todayStr.split('-').map(Number);
    const graceDays = this.configService.get<number>(
      'cron.imageRetentionGraceDays',
      0,
    );
    const cutoffDate = new Date(
      Date.UTC(yyyy, mm - 1, dd - graceDays, 0, 0, 0, 0),
    );

    try {
      this.logger.log(
        `Image cleanup started. cutoffDate=${cutoffDate.toISOString()}, graceDays=${graceDays}`,
      );

      // Paginated drain loop — processes all eligible records in one execution.
      while (!lock.isAborted()) {
        const batch = await this.prisma.attendanceDetail.findMany({
          where: {
            imagePath: { not: '' },
            NOT: { imagePath: { startsWith: '[PURGED' } },
            attendance: {
              session: {
                schedule: {
                  section: {
                    semester: {
                      semesterEndDate: { lt: cutoffDate },
                      isActive: false,
                    },
                  },
                },
              },
            },
          },
          select: { detailId: true, imagePath: true },
          take: BATCH_SIZE,
        });

        if (batch.length === 0) break; // All eligible records processed

        const purgedIds: string[] = [];

        // Step 1: Delete physical files
        for (const item of batch) {
          try {
            await this.attendanceStorage.deleteAttendancePhoto(item.imagePath);
            purgedIds.push(item.detailId);
            totalDeleted++;
          } catch (err) {
            totalFailed++;
            this.logger.warn(
              `Skipping file delete for detailId=${item.detailId}: ${(err as Error).message}`,
            );
          }
        }

        // Step 2: Update DB metadata (separate from file deletion, outside the file I/O)
        if (purgedIds.length > 0) {
          await this.prisma.attendanceDetail.updateMany({
            where: { detailId: { in: purgedIds } },
            data: { imagePath: PURGED_TOMBSTONE },
          });
        }

        // If the batch was smaller than BATCH_SIZE, we reached the end
        if (batch.length < BATCH_SIZE) break;
      }

      if (lock.isAborted()) {
        this.logger.warn(
          'Image cleanup aborted: Redis lock was lost mid-execution.',
        );
      }

      await this.prisma.auditLog.create({
        data: {
          actorId: null,
          actionType: 'ATTENDANCE_IMAGE_PURGE',
          status: lock.isAborted()
            ? 'partial_failure'
            : totalFailed === 0
              ? 'success'
              : 'partial_failure',
          payloadDetails: {
            totalDeleted,
            totalFailed,
            cutoffDate: cutoffDate.toISOString(),
            graceDays,
            executionDurationMs: Date.now() - startMs,
          },
        },
      });

      this.logger.log(
        `Image cleanup complete. deleted=${totalDeleted}, failed=${totalFailed}, ` +
          `duration=${Date.now() - startMs}ms`,
      );
    } catch (err) {
      this.logger.error(
        `Image cleanup job crashed: ${(err as Error).message}`,
        (err as Error).stack,
      );
      await this.prisma.auditLog
        .create({
          data: {
            actorId: null,
            actionType: 'ATTENDANCE_IMAGE_PURGE',
            status: 'failed',
            failureReason: (err as Error).message,
            payloadDetails: {
              totalDeleted,
              totalFailed,
              cutoffDate: cutoffDate.toISOString(),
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
