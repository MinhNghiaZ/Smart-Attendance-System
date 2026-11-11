import { Module } from '@nestjs/common';
import { AiClientModule } from '../ai-client/ai-client.module';
import { FaceRecognitionModule } from '../face-recognition/face-recognition.module';
import { BiometricsController } from './biometrics.controller';
import { BiometricsService } from './biometrics.service';
import { BiometricStorageService } from './services/biometric-storage.service';
import { DatabaseModule } from '../database/database.module';

/**
 * BiometricsModule — feature module for student biometric face registration.
 *
 * Provides:
 *   BiometricsController — HTTP routes (register, image retrieval, delete)
 *   BiometricsService    — registration pipeline orchestrator
 *   BiometricStorageService — AES-256-GCM filesystem encryption manager
 *
 * Imports:
 *   FaceRecognitionModule — provides FaceRecognitionService (encapsulates
 *                           OrthogonalTransformService + pgvector operations)
 *   AiClientModule        — provides AiServiceClient (FastAPI HTTP client)
 *   DatabaseModule        — provides PrismaService (used in controller
 *                           for lecturer enrollment check)
 */
@Module({
  imports: [FaceRecognitionModule, AiClientModule, DatabaseModule],
  controllers: [BiometricsController],
  providers: [BiometricsService, BiometricStorageService],
  exports: [BiometricsService, BiometricStorageService],
})
export class BiometricsModule {}
