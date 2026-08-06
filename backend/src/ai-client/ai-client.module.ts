import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { AiServiceClient } from './ai-client.service';

/**
 * AiClientModule — provides AiServiceClient for HTTP communication with the
 * FastAPI AI service (POST /api/faces/verify).
 *
 * Imports HttpModule (provides HttpService backed by Axios).
 * ConfigModule is global, so no explicit import is needed.
 *
 * Export AiServiceClient so AttendanceModule and any future feature modules
 * can inject it without re-declaring the module.
 */
@Module({
  imports: [HttpModule],
  providers: [AiServiceClient],
  exports: [AiServiceClient],
})
export class AiClientModule {}
