import { Module } from '@nestjs/common';
import { FaceRecognitionService } from './face-recognition.service';

/**
 * FaceRecognitionModule — provides FaceRecognitionService for native pgvector
 * Cosine distance face matching.
 *
 * PrismaService is provided by the global DatabaseModule.
 * RedisService is provided by the global RedisModule.
 * Neither needs to be imported explicitly here.
 *
 * Export FaceRecognitionService so AttendanceModule and future feature modules
 * can inject it without declaring this module in their own imports array.
 */
@Module({
  providers: [FaceRecognitionService],
  exports: [FaceRecognitionService],
})
export class FaceRecognitionModule {}
