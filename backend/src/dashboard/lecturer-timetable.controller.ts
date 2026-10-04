import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { LecturerTimetableService } from './lecturer-timetable.service';
import {
  CancelSessionDto,
  CreateMakeUpSessionDto,
  RescheduleSessionDto,
  TimetableQueryDto,
  TimetableScheduleDto,
  TimetableSessionDto,
} from './dto/timetable.dto';

/**
 * LecturerTimetableController — timetable view and session management for lecturers.
 *
 * All endpoints are guarded by @Roles('lecturer').
 * lecturerId is resolved exclusively from req.user.sub (JWT) — never from body/query.
 */
@ApiBearerAuth('bearer')
@ApiTags('Lecturer — Timetable')
@Controller('lecturer/timetable')
@Roles('lecturer')
export class LecturerTimetableController {
  constructor(private readonly timetableService: LecturerTimetableService) {}

  // ── GET /lecturer/timetable/schedules ─────────────────────────────────────

  @ApiOperation({
    summary: '[Lecturer] Get recurring schedules (timetable grid)',
    description:
      'Returns all recurring section_schedule rows for the calling lecturer. ' +
      'Optionally filtered to a specific semester. Defaults to the active semester.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of recurring schedules',
    type: [TimetableScheduleDto],
  })
  @Get('schedules')
  async getSchedules(
    @Query() query: TimetableQueryDto,
    @Req() req: Request,
  ): Promise<TimetableScheduleDto[]> {
    return this.timetableService.getLecturerSchedules(req.user!.sub, query);
  }

  // ── GET /lecturer/timetable/sessions ─────────────────────────────────────

  @ApiOperation({
    summary: '[Lecturer] Get weekly class sessions',
    description:
      'Returns concrete class_session rows for the calling lecturer for the given week. ' +
      'weekStart must be a Monday in YYYY-MM-DD format. Defaults to the current week.',
  })
  @ApiResponse({
    status: 200,
    description: 'List of weekly sessions',
    type: [TimetableSessionDto],
  })
  @Get('sessions')
  async getWeeklySessions(
    @Query() query: TimetableQueryDto,
    @Req() req: Request,
  ): Promise<TimetableSessionDto[]> {
    return this.timetableService.getLecturerWeeklySessions(
      req.user!.sub,
      query,
    );
  }

  // ── GET /lecturer/timetable/schedules/:id ─────────────────────────────────

  @ApiOperation({
    summary: '[Lecturer] Get a single recurring schedule detail',
    description:
      'Returns full detail for one section_schedule. IDOR-protected.',
  })
  @ApiParam({ name: 'id', description: 'Schedule UUID', type: String })
  @ApiResponse({ status: 200, type: TimetableScheduleDto })
  @ApiResponse({ status: 403, description: 'Not your schedule' })
  @ApiResponse({ status: 404, description: 'Schedule not found' })
  @Get('schedules/:id')
  async getScheduleDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<TimetableScheduleDto> {
    return this.timetableService.getScheduleDetail(id, req.user!.sub);
  }

  // ── PATCH /lecturer/timetable/sessions/:id/reschedule ─────────────────────

  @ApiOperation({
    summary: '[Lecturer] Reschedule a single class session to a new date',
    description:
      'Moves one specific session to a new date. Does NOT affect other sessions ' +
      'of the same recurring schedule. Atomic — cancels + creates in one transaction. ' +
      'IDOR-protected: only the owning lecturer can reschedule.',
  })
  @ApiParam({ name: 'id', description: 'Session UUID', type: String })
  @ApiResponse({ status: 200, type: TimetableSessionDto })
  @ApiResponse({
    status: 400,
    description: 'Session already completed/ongoing, or bad dates',
  })
  @ApiResponse({ status: 403, description: 'Not your session' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @ApiResponse({ status: 409, description: 'Date conflict' })
  @Patch('sessions/:id/reschedule')
  async rescheduleSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleSessionDto,
    @Req() req: Request,
  ): Promise<TimetableSessionDto> {
    return this.timetableService.rescheduleSession(id, dto, req.user!.sub);
  }

  // ── PATCH /lecturer/timetable/sessions/:id/cancel ─────────────────────────

  @ApiOperation({
    summary: '[Lecturer] Cancel a single class session',
    description:
      'Marks one session as cancelled. Cannot cancel sessions that already have ' +
      'attendance records. IDOR-protected.',
  })
  @ApiParam({ name: 'id', description: 'Session UUID', type: String })
  @ApiResponse({ status: 200, description: 'Session cancelled' })
  @ApiResponse({
    status: 400,
    description: 'Already completed / already cancelled',
  })
  @ApiResponse({ status: 403, description: 'Not your session' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @ApiResponse({ status: 409, description: 'Attendance records exist' })
  @Patch('sessions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelSessionDto,
    @Req() req: Request,
  ): Promise<{ message: string; sessionId: string }> {
    return this.timetableService.cancelSession(id, dto, req.user!.sub);
  }

  // ── POST /lecturer/timetable/sessions/makeup ─────────────────────────────

  @ApiOperation({
    summary: '[Lecturer] Create a make-up (extra) class session',
    description:
      'Creates an additional one-off session for a section on a specific date. ' +
      'The date must be within the semester bounds and must not conflict with an ' +
      'existing session for the same section. IDOR-protected.',
  })
  @ApiResponse({
    status: 201,
    description: 'Make-up session created',
    type: TimetableSessionDto,
  })
  @ApiResponse({ status: 400, description: 'Date out of bounds or bad times' })
  @ApiResponse({ status: 403, description: 'Not your section' })
  @ApiResponse({
    status: 409,
    description: 'Session already exists on that date',
  })
  @Post('sessions/makeup')
  @HttpCode(HttpStatus.CREATED)
  async createMakeUpSession(
    @Body() dto: CreateMakeUpSessionDto,
    @Req() req: Request,
  ): Promise<TimetableSessionDto> {
    return this.timetableService.createMakeUpSession(dto, req.user!.sub);
  }
}
