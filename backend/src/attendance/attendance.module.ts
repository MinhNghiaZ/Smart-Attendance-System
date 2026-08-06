import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AttendanceController } from './attendance.controller';
import { ATTENDANCE_QUEUE_NAME } from './constants/attendance-queue.constants';
import { AttendanceProcessor } from './attendance.processor';
import { AttendanceService } from './attendance.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: ATTENDANCE_QUEUE_NAME,
    }),
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceProcessor],
  exports: [AttendanceService],
})
export class AttendanceModule {}
