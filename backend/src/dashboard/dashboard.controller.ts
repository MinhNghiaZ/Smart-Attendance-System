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
import {
  ActiveClassItemDto,
  AdminStatsResponseDto,
  LecturerStatsResponseDto,
  LecturerTodaySessionDto,
  StudentStatsResponseDto,
} from './dto/dashboard-response.dto';

/**
 * DashboardController — aggregate statistics endpoints for all three roles.
 *
 * All routes are read-only and protected by JWT + role guards.
 * No mutation happens here.
 */
@ApiBearerAuth('bearer')
@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  // ── GET /dashboard/admin/stats & /dashboard/admin-stats ───────────────────

  @ApiOperation({
    summary: '[Admin] Get KPI statistics for the admin dashboard',
    description:
      'Returns total classes, total students, overall attendance rate, ' +
      'and active sessions right now.',
  })
  @ApiResponse({
    status: 200,
    description: 'Admin KPI stats',
    type: AdminStatsResponseDto,
  })
  @Get(['admin/stats', 'admin-stats'])
  @Roles('admin')
  async getAdminStats(): Promise<AdminStatsResponseDto> {
    return this.dashboardService.getAdminStats();
  }

  // ── GET /dashboard/admin/active-classes ────────────────────────────────────

  @ApiOperation({
    summary:
      '[Admin] Get list of active (ongoing/completed today) class sessions',
    description:
      'Returns up to 50 class sessions that are ongoing or were completed today, ' +
      'with attendance ratio.',
  })
  @ApiResponse({
    status: 200,
    description: 'Active class list',
    type: [ActiveClassItemDto],
  })
  @Get('admin/active-classes')
  @Roles('admin')
  async getAdminActiveClasses(): Promise<ActiveClassItemDto[]> {
    return this.dashboardService.getAdminActiveClasses();
  }

  // ── GET /dashboard/lecturer/stats & /dashboard/lecturer-stats ──────────────

  @ApiOperation({
    summary: '[Lecturer] Get KPI statistics for the lecturer dashboard',
    description:
      'Returns assigned classes count, total enrolled students, ' +
      'average attendance rate, and today session count for the requesting lecturer.',
  })
  @ApiResponse({
    status: 200,
    description: 'Lecturer KPI stats',
    type: LecturerStatsResponseDto,
  })
  @Get(['lecturer/stats', 'lecturer-stats'])
  @Roles('lecturer')
  async getLecturerStats(
    @Req() req: Request,
  ): Promise<LecturerStatsResponseDto> {
    return this.dashboardService.getLecturerStats(req.user!.sub);
  }

  // ── GET /dashboard/lecturer/today-sessions ─────────────────────────────────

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
  @Get('lecturer/today-sessions')
  @Roles('lecturer')
  async getLecturerTodaySessions(
    @Req() req: Request,
  ): Promise<LecturerTodaySessionDto[]> {
    return this.dashboardService.getLecturerTodaySessions(req.user!.sub);
  }

  // ── GET /dashboard/student/stats & /dashboard/student-stats ───────────────

  @ApiOperation({
    summary: '[Student] Get attendance statistics for the student dashboard',
    description:
      "Returns the student's overall attendance rate, per-status totals, " +
      'enrolled course count, and list of at-risk courses (absent rate > 20%).',
  })
  @ApiResponse({
    status: 200,
    description: 'Student attendance stats',
    type: StudentStatsResponseDto,
  })
  @Get(['student/stats', 'student-stats'])
  @Roles('student')
  async getStudentStats(@Req() req: Request): Promise<StudentStatsResponseDto> {
    return this.dashboardService.getStudentStats(req.user!.sub);
  }
}
