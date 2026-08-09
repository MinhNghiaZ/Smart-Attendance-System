import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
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
}
