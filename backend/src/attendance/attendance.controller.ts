import {
  Controller,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { AttendanceService } from './attendance.service';
import { SubmitAttendanceDto } from './dto/submit-attendance.dto';

@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Roles('student')
  @Post('check-in')
  @HttpCode(HttpStatus.ACCEPTED)
  async checkIn(@Req() req: Request, @Body() dto: SubmitAttendanceDto) {
    const studentId = req.user!.sub;
    // Extract real client IP (trust X-Forwarded-For from reverse proxy in production)
    const ipAddress =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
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
}
