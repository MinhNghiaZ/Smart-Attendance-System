import {
  Controller,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Sse,
  MessageEvent,
  ForbiddenException,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { Roles } from '../auth/decorators/roles.decorator';
import { AttendanceService } from './attendance.service';
import { AttendanceRealtimeService } from './live/attendance-realtime.service';
import { SubmitAttendanceDto } from './dto/submit-attendance.dto';

@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly realtime: AttendanceRealtimeService,
  ) {}

  @Roles('student')
  @Post('check-in')
  @HttpCode(HttpStatus.ACCEPTED)
  async checkIn(@Req() req: Request, @Body() dto: SubmitAttendanceDto) {
    const studentId = req.user!.sub;
    // Extract real client IP (trust X-Forwarded-For from reverse proxy in production)
    const ipAddress =
      (req.headers['x-forwarded-for'] as string | undefined)
        ?.split(',')[0]
        ?.trim() ??
      req.ip ??
      '0.0.0.0';
    return this.attendanceService.enqueueCheckIn(studentId, dto, ipAddress);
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
}
