import { Controller, Get, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { DashboardService } from './dashboard.service';
import { LecturerTodaySessionDto } from './dto/dashboard-response.dto';

/**
 * LecturerController — exposes lecturer-scoped convenience routes such as
 * GET /lecturer/sessions/today.
 */
@ApiBearerAuth('bearer')
@ApiTags('Lecturer')
@Controller('lecturer')
export class LecturerController {
  constructor(private readonly dashboardService: DashboardService) {}

  // ── GET /lecturer/sessions/today ───────────────────────────────────────────

  @ApiOperation({
    summary:
      "[Lecturer] Get today's class sessions for the requesting lecturer",
    description:
      "Returns all of the lecturer's class sessions scheduled for today, " +
      'with live check-in progress counts.',
  })
  @ApiResponse({
    status: 200,
    description: "Today's session list",
    type: [LecturerTodaySessionDto],
  })
  @Get('sessions/today')
  @Roles('lecturer')
  async getLecturerTodaySessions(
    @Req() req: Request,
  ): Promise<LecturerTodaySessionDto[]> {
    return this.dashboardService.getLecturerTodaySessions(req.user!.sub);
  }
}
