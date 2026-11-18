import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma.service';
import { RedisLockService } from '../services/redis-lock.service';
import {
  attendanceDeadline,
  canFinalizePending,
  CHECKIN_EXPIRED_NOTE,
  expiredAttendanceNote,
  isAttendanceExpired,
} from '../../attendance/utils/attendance-expiry.util';

const SESSION_BATCH_SIZE = 100;

/** Reconciles missed attendance, including sessions missed during downtime. */
@Injectable()
export class AttendanceFinalizationJob {
  private readonly logger = new Logger(AttendanceFinalizationJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisLock: RedisLockService,
  ) {}

  @Cron('* * * * *', {
    name: 'job:attendance-finalization',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  async handleFinalization(): Promise<void> {
    const lock = await this.redisLock.acquireLock(
      'lock:cron:attendance-finalization',
      30_000,
      { enableHeartbeat: true },
    );
    if (!lock) return;
    const now = new Date();
    const today = new Date(
      new Date(now.getTime() + 7 * 60 * 60_000).toISOString().slice(0, 10),
    );
    let cursor: string | undefined;
    try {
      while (!lock.isAborted()) {
        const sessions = await this.prisma.classSession.findMany({
          where: {
            sessionStatus: { not: 'cancelled' },
            sessionDate: { lte: today },
          },
          select: { sessionId: true },
          orderBy: { sessionId: 'asc' },
          take: SESSION_BATCH_SIZE,
          ...(cursor ? { cursor: { sessionId: cursor }, skip: 1 } : {}),
        });
        if (!sessions.length) break;
        for (const session of sessions) {
          if (lock.isAborted()) break;
          try {
            await this.finalizeSession(session.sessionId, now);
          } catch (error) {
            // Including serialization conflicts: the next tick retries this session.
            await this.reportFailure(error, session.sessionId);
          }
        }
        cursor = sessions[sessions.length - 1].sessionId;
      }
    } catch (error) {
      await this.reportFailure(error);
    } finally {
      await lock.release();
    }
  }

  private async finalizeSession(sessionId: string, now: Date): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        // Re-read inside the transaction: the lecturer may have extended/cancelled it.
        const session = await tx.classSession.findUnique({
          where: { sessionId },
          include: { schedule: { include: { section: true } } },
        });
        if (!session || !isAttendanceExpired(session, now)) return;

        const deadline = attendanceDeadline(session);
        const enrollments = await tx.enrollment.findMany({
          where: { sectionId: session.schedule.sectionId },
          select: {
            enrollmentId: true,
            createdAt: true,
            attendances: {
              where: { sessionId },
              select: {
                attendanceId: true,
                status: true,
                checkInMethod: true,
                note: true,
                checkedInAt: true,
                updatedAt: true,
                verificationSummary: true,
              },
            },
          },
        });
        // Never create historical absences for students who joined after the window.
        const eligible = enrollments.filter(
          (e) => !e.createdAt || e.createdAt <= deadline,
        );
        const missing = eligible.filter((e) => !e.attendances.length);
        let created = 0;
        let updated = 0;
        if (missing.length) {
          const result = await tx.attendance.createMany({
            data: missing.map((e) => ({
              enrollmentId: e.enrollmentId,
              sessionId,
              status: 'absent' as const,
              note: CHECKIN_EXPIRED_NOTE,
            })),
            skipDuplicates: true,
          });
          created = result.count;
        }
        for (const enrollment of eligible) {
          const attendance = enrollment.attendances[0];
          if (!attendance || !canFinalizePending(attendance, now)) continue;
          const result = await tx.attendance.updateMany({
            // Compare-and-set also protects changes made by an in-flight worker.
            where: {
              attendanceId: attendance.attendanceId,
              status: 'pending',
              checkInMethod: attendance.checkInMethod,
              note: attendance.note,
              updatedAt: attendance.updatedAt,
              checkedInAt: attendance.checkedInAt,
            },
            data: {
              status: 'absent',
              note: expiredAttendanceNote(attendance.note),
              updatedAt: now,
            },
          });
          updated += result.count;
        }
        if (created + updated > 0) {
          await tx.auditLog.create({
            data: {
              actorId: null,
              sessionId,
              actionType: 'ATTENDANCE_AUTO_FINALIZED',
              status: 'success',
              payloadDetails: {
                created,
                updated,
                deadline: deadline.toISOString(),
                reason: 'CHECKIN_EXPIRED',
              },
            },
          });
        }
      },
      { isolationLevel: 'Serializable', timeout: 30_000 },
    );
  }

  private async reportFailure(
    error: unknown,
    sessionId?: string,
  ): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    this.logger.error(
      `Attendance finalization failed (${sessionId ?? 'scan'}): ${message}`,
    );
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: null,
          actionType: 'ATTENDANCE_AUTO_FINALIZED',
          status: 'failed',
          failureReason: message.slice(0, 500),
          payloadDetails: { sessionId: sessionId ?? null },
        },
      });
    } catch (auditError) {
      this.logger.error(
        `Cannot audit finalization failure: ${String(auditError)}`,
      );
    }
  }
}
