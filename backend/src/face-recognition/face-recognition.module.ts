import { Module } from '@nestjs/common';
import { OrthogonalTransformService } from '../common/crypto/orthogonal-transform.service';
import { FaceRecognitionService } from './face-recognition.service';

/**
 * FaceRecognitionModule — provides FaceRecognitionService for native pgvector
 * Cosine distance face matching, and OrthogonalTransformService for secret
 * 512×512 matrix transformation of ArcFace embeddings.
 *
 * PrismaService is provided by the global DatabaseModule.
 * RedisService is provided by the global RedisModule.
 * Neither needs to be imported explicitly here.
 *
 * Export both services so AttendanceModule, BiometricsModule, and future
 * feature modules can inject them without re-declaring this module.
 */
@Module({
  providers: [OrthogonalTransformService, FaceRecognitionService],
  exports: [OrthogonalTransformService, FaceRecognitionService],
})
export class FaceRecognitionModule {}
