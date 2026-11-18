import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../database/database.module';
import { AttendanceModule } from '../attendance/attendance.module';
import { RedisLockService } from './services/redis-lock.service';
import { SessionGenerationJob } from './tasks/session-generation.job';
import { AttendanceImageCleanupJob } from './tasks/attendance-image-cleanup.job';
import { SessionStatusUpdateJob } from './tasks/session-status-update.job';
import { AttendanceFinalizationJob } from './tasks/attendance-finalization.job';

/**
 * JobsModule — registers all automated scheduled jobs and supporting services.
 *
 * Imports:
 *   - ScheduleModule.forRoot() initializes the @nestjs/schedule scheduler.
 *   - DatabaseModule provides PrismaService (global, but explicit for clarity).
 *   - AttendanceModule exports AttendanceStorageService needed by Job 2.
 *   - RedisModule is @Global(), so RedisService is available without explicit import.
 *   - ConfigModule is @Global(), so ConfigService is available without explicit import.
 */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    DatabaseModule,
    AttendanceModule,
    ConfigModule,
  ],
  providers: [
    RedisLockService,
    SessionGenerationJob,
    AttendanceImageCleanupJob,
    SessionStatusUpdateJob,
    AttendanceFinalizationJob,
  ],
})
export class JobsModule {}
