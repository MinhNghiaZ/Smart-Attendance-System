import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { LecturerController } from './lecturer.controller';
import { LecturerTimetableController } from './lecturer-timetable.controller';
import { DashboardService } from './dashboard.service';
import { LecturerTimetableService } from './lecturer-timetable.service';

/**
 * DashboardModule — exposes aggregate read-only statistics for all three roles,
 * plus the lecturer timetable management endpoints.
 *
 * Dependencies:
 * - PrismaService (via DatabaseModule which is @Global in app.module)
 * - No other modules needed; all joins are done in service layer via Prisma
 */
@Module({
  controllers: [
    DashboardController,
    LecturerController,
    LecturerTimetableController,
  ],
  providers: [DashboardService, LecturerTimetableService],
})
export class DashboardModule {}
