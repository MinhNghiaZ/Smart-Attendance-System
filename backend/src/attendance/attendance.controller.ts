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
  Res,
  Sse,
  MessageEvent,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { Roles } from '../auth/decorators/roles.decorator';
import { AttendanceService } from './attendance.service';
import { AttendanceRealtimeService } from './live/attendance-realtime.service';
import { SubmitAttendanceDto } from './dto/submit-attendance.dto';
import { SessionAttendanceQueryDto } from './dto/session-attendance-query.dto';
import { SessionAttendanceDetailResponseDto } from './dto/session-attendance-response.dto';
import {
  BatchAttendanceOverrideDto,
  SingleAttendanceOverrideDto,
} from './dto/attendance-override.dto';
import {
  FaceReviewActionResponseDto,
  FaceReviewItemDto,
} from './dto/face-review.dto';
import {
  SessionControlsResponseDto,
  UpdateSessionControlsDto,
} from './dto/update-session-controls.dto';
import { getClientIp } from '../common/utils/client-ip.util';

@ApiBearerAuth('bearer')
@ApiTags('Attendance')
@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly realtime: AttendanceRealtimeService,
  ) {}

  @ApiOperation({ summary: '[Student] Submit a face check-in' })
  @ApiResponse({ status: 202, description: 'Check-in queued' })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Roles('student')
  @Post('check-in')
  @HttpCode(HttpStatus.ACCEPTED)
  async checkIn(@Req() req: Request, @Body() dto: SubmitAttendanceDto) {
    const studentId = req.user!.sub;
    // Extract real client IP, prioritizing Cloudflare CF-Connecting-IP and proxy headers
    const ipAddress = getClientIp(req);
    const deviceInfo =
      (req.headers?.['user-agent'] as string) ?? 'Mobile / PWA Check-in';
    return this.attendanceService.enqueueCheckIn(
      studentId,
      dto,
      ipAddress,
      deviceInfo,
    );
  }

  /**
   * Polling endpoint — frontend gọi mỗi 1.5s sau khi submit check-in
   * để nhận kết quả xử lý từ BullMQ worker.
   *
   * GET /attendance/jobs/:jobId/status
   */
  @Roles('student')
  @Get('jobs/:jobId/status')
  async getJobStatus(@Param('jobId') jobId: string) {
    return this.attendanceService.getJobStatus(jobId);
  }

  /**
   * Dashboard student — lấy lịch học hôm nay kèm trạng thái điểm danh.
   *
   * GET /attendance/sessions/today
   *
   * IMPORTANT: This literal route MUST be declared before GET sessions/:sessionId
   * so NestJS can resolve 'today' as a literal before treating it as a UUID param.
   */
  @Roles('student')
  @Get('sessions/today')
  async getTodaySessions(@Req() req: Request) {
    const studentId = req.user!.sub;
    return this.attendanceService.getTodaySessions(studentId);
  }

  /**
   * History student — lấy lịch sử điểm danh.
   *
   * GET /attendance/history
   */
  @Roles('student')
  @Get('history')
  async getStudentHistory(@Req() req: Request) {
    const studentId = req.user!.sub;
    return this.attendanceService.getStudentAttendanceHistory(studentId);
  }

  /**
   * Student SSE — push the check-in job result as soon as the worker finishes.
   * The stream auto-closes at 45s (server-side) or on the terminal result.
   *
   * GET /attendance/jobs/:jobId/events
   */
  @Sse('jobs/:jobId/events')
  @Roles('student')
  jobEvents(
    @Param('jobId') jobId: string,
    @Req() req: Request,
  ): Observable<MessageEvent> {
    const studentId = req.user!.sub;
    if (!jobId.startsWith(`${studentId}-`)) {
      throw new ForbiddenException('Not authorized for this job');
    }
    return this.realtime.jobEvents(jobId);
  }

  // ── GET /attendance/sessions/:sessionId ───────────────────────────────────
  // MUST be declared AFTER the literal GET sessions/today

  @ApiOperation({
    summary: '[Admin|Lecturer] Get full attendance roster for a session',
    description:
      'Returns session info, attendance summary, and per-student records with biometric telemetry. ' +
      'Lecturer: must own the section.',
  })
  @ApiParam({
    name: 'sessionId',
    description: 'Class session UUID',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Session attendance detail',
    type: SessionAttendanceDetailResponseDto,
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @Get('sessions/:sessionId')
  @Roles('admin', 'lecturer')
  async getSessionAttendance(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query() query: SessionAttendanceQueryDto,
    @Req() req: Request,
  ): Promise<SessionAttendanceDetailResponseDto> {
    return this.attendanceService.getSessionAttendance(
      sessionId,
      query,
      req.user!.sub,
      req.user!.role as 'admin' | 'lecturer',
    );
  }

  // ── PATCH /attendance/sessions/:sessionId/records ─────────────────────────
  // MUST be declared BEFORE PATCH :attendanceId

  @ApiOperation({
    summary:
      '[Admin|Lecturer] Batch manual override of attendance records for a session',
    description:
      'Atomically upserts attendance status for multiple students in a session. ' +
      'A mandatory reason is required for each override (audit log). ' +
      'Pending is not a valid override target status.',
  })
  @ApiParam({
    name: 'sessionId',
    description: 'Class session UUID',
    type: String,
  })
  @ApiResponse({ status: 200, description: 'Batch override result' })
  @ApiResponse({ status: 400, description: 'Invalid status or missing reason' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @Patch('sessions/:sessionId/records')
  @Roles('admin', 'lecturer')
  async batchOverrideAttendance(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: BatchAttendanceOverrideDto,
    @Req() req: Request,
  ): Promise<{ overridden: number; failed: string[] }> {
    return this.attendanceService.batchOverrideAttendance(
      sessionId,
      dto,
      req.user!.sub,
      req.user!.role as 'admin' | 'lecturer',
    );
  }

  // ── PATCH /attendance/sessions/:sessionId/controls ────────────────────────
  // MUST be declared BEFORE PATCH :attendanceId

  @ApiOperation({
    summary: '[Admin|Lecturer] Toggle session security validation controls',
    description:
      'Updates face, GPS, and/or network validation flags on a class session. ' +
      'Changes only affect future BullMQ check-in submissions. ' +
      'At least one flag must be provided.',
  })
  @ApiParam({
    name: 'sessionId',
    description: 'Class session UUID',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Updated session controls',
    type: SessionControlsResponseDto,
  })
  @ApiResponse({ status: 400, description: 'No fields provided' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Session not found' })
  @Patch('sessions/:sessionId/controls')
  @Roles('admin', 'lecturer')
  async updateSessionControls(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: UpdateSessionControlsDto,
    @Req() req: Request,
  ): Promise<SessionControlsResponseDto> {
    return this.attendanceService.updateSessionControls(
      sessionId,
      dto,
      req.user!.sub,
      req.user!.role as 'admin' | 'lecturer',
    );
  }

  /**
   * Lecturer SSE — live roster snapshot + per-check-in updates for a session
   * the lecturer teaches. Emits { type: 'snapshot', data: roster[] } on connect,
   * then { type: 'attendance-update', data: {...} } as check-ins complete.
   *
   * GET /attendance/sessions/:sessionId/live
   */
  @Sse('sessions/:sessionId/live')
  @Roles('lecturer')
  async sessionLive(
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
  ): Promise<Observable<MessageEvent>> {
    await this.realtime.assertLecturerOwnsSession(sessionId, req.user!.sub);
    return this.realtime.sessionEvents(sessionId);
  }

  // ── Face Re-registration Review Endpoints ─────────────────────────────────

  @ApiOperation({
    summary:
      '[Lecturer|Admin] Get pending face re-registration reviews for a session',
  })
  @ApiParam({ name: 'sessionId', type: String })
  @ApiResponse({ status: 200, type: [FaceReviewItemDto] })
  @Get('sessions/:sessionId/pending-face-reviews')
  @Roles('admin', 'lecturer')
  async getPendingFaceReviews(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Req() req: Request,
  ): Promise<FaceReviewItemDto[]> {
    return this.attendanceService.getPendingFaceReviews(
      sessionId,
      req.user!.sub,
      req.user!.role,
    );
  }

  @ApiOperation({
    summary: '[Lecturer|Admin] Approve a student face re-registration',
  })
  @ApiParam({ name: 'sessionId', type: String })
  @ApiParam({ name: 'attendanceId', type: String })
  @ApiResponse({ status: 200, type: FaceReviewActionResponseDto })
  @Post('sessions/:sessionId/face-reviews/:attendanceId/approve')
  @Roles('admin', 'lecturer')
  async approveFaceReview(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('attendanceId', ParseUUIDPipe) attendanceId: string,
    @Req() req: Request,
  ): Promise<FaceReviewActionResponseDto> {
    return this.attendanceService.approveFaceReview(
      sessionId,
      attendanceId,
      req.user!.sub,
      req.user!.role,
    );
  }

  @ApiOperation({
    summary: '[Lecturer|Admin] Reject a student face re-registration',
  })
  @ApiParam({ name: 'sessionId', type: String })
  @ApiParam({ name: 'attendanceId', type: String })
  @ApiResponse({ status: 200, type: FaceReviewActionResponseDto })
  @Post('sessions/:sessionId/face-reviews/:attendanceId/reject')
  @Roles('admin', 'lecturer')
  async rejectFaceReview(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('attendanceId', ParseUUIDPipe) attendanceId: string,
    @Req() req: Request,
  ): Promise<FaceReviewActionResponseDto> {
    return this.attendanceService.rejectFaceReview(
      sessionId,
      attendanceId,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── PATCH /attendance/:attendanceId ──────────────────────────────────────
  // MUST be declared AFTER all longer PATCH sessions/* routes

  @ApiOperation({
    summary: '[Admin|Lecturer] Override a single attendance record',
    description:
      'Sets a new status on an individual attendance record. ' +
      'Preserves original biometric telemetry in attendance_details. ' +
      'A mandatory reason is required for auditability.',
  })
  @ApiParam({
    name: 'attendanceId',
    description: 'Attendance record UUID',
    type: String,
  })
  @ApiResponse({ status: 200, description: 'Updated attendance status' })
  @ApiResponse({ status: 400, description: 'Invalid status or missing reason' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Attendance record not found' })
  @Patch(':attendanceId')
  @Roles('admin', 'lecturer')
  async overrideSingleAttendance(
    @Param('attendanceId', ParseUUIDPipe) attendanceId: string,
    @Body() dto: SingleAttendanceOverrideDto,
    @Req() req: Request,
  ): Promise<{ attendanceId: string; status: string; updatedAt: string }> {
    return this.attendanceService.overrideSingleAttendance(
      attendanceId,
      dto,
      req.user!.sub,
      req.user!.role as 'admin' | 'lecturer',
    );
  }

  // ── GET /attendance/:attendanceId/image ───────────────────────────────────

  @ApiOperation({
    summary: '[Student|Lecturer|Admin] Get decrypted attendance check-in photo',
    description:
      'Decrypts and streams the check-in photo for the given attendanceId. ' +
      'Accessible by the student owner, the section lecturer, or an admin.',
  })
  @ApiParam({
    name: 'attendanceId',
    description: 'Attendance record UUID',
    type: String,
  })
  @ApiResponse({ status: 200, description: 'Streams decrypted check-in image' })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({
    status: 404,
    description: 'Attendance record or image not found',
  })
  @Roles('student', 'admin', 'lecturer')
  @Get(':attendanceId/image')
  async getAttendanceImage(
    @Param('attendanceId', ParseUUIDPipe) attendanceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, mimeType } =
      await this.attendanceService.getAttendanceImage(
        attendanceId,
        req.user!.sub,
        req.user!.role,
      );

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  }
}
