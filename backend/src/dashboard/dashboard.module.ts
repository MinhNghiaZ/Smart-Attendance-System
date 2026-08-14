import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { LecturerController } from './lecturer.controller';
import { DashboardService } from './dashboard.service';

/**
 * DashboardModule — exposes aggregate read-only statistics for all three roles.
 *
 * Dependencies:
 * - PrismaService (via DatabaseModule which is @Global in app.module)
 * - No other modules needed; all joins are done in DashboardService via Prisma
 */
@Module({
  controllers: [DashboardController, LecturerController],
  providers: [DashboardService],
})
export class DashboardModule {}
