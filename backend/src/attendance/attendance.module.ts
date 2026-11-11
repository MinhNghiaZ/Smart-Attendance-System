import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AiClientModule } from '../ai-client/ai-client.module';
import { FaceRecognitionModule } from '../face-recognition/face-recognition.module';
import { GeofencingModule } from '../geofencing/geofencing.module';
import { NetworkModule } from '../network/network.module';
import { DatabaseModule } from '../database/database.module';
import { BiometricsModule } from '../biometrics/biometrics.module';
import { AttendanceController } from './attendance.controller';
import { ATTENDANCE_QUEUE_NAME } from './constants/attendance-queue.constants';
import { AttendanceEventRelay } from './live/attendance-event.relay';
import { AttendanceRealtimeService } from './live/attendance-realtime.service';
import { AttendanceProcessor } from './attendance.processor';
import { AttendanceService } from './attendance.service';
import { AttendanceStorageService } from './services/attendance-storage.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: ATTENDANCE_QUEUE_NAME,
    }),
    DatabaseModule,
    NetworkModule,
    GeofencingModule,
    AiClientModule,
    FaceRecognitionModule,
    BiometricsModule,
  ],
  controllers: [AttendanceController],
  providers: [
    AttendanceService,
    AttendanceProcessor,
    AttendanceEventRelay,
    AttendanceRealtimeService,
    AttendanceStorageService,
  ],
  exports: [AttendanceService, AttendanceStorageService],
})
export class AttendanceModule {}
