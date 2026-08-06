import { NestFactory } from '@nestjs/core';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser') as typeof import('cookie-parser');
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { CustomValidationPipe } from './common/pipes/validation.pipe';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Register global filter and validation pipe
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(new CustomValidationPipe());

  // Parse cookies — required for HttpOnly JWT cookies read in AuthController.
  app.use(cookieParser());

  // Ensures SIGINT (Ctrl+C) and SIGTERM (Docker/k8s stop) trigger
  // onModuleDestroy() so PrismaService.$disconnect() runs before exit.
  app.enableShutdownHooks();

  // CORS origin is read from ALLOWED_ORIGIN env var (validated at startup).
  const configService = app.get(ConfigService);
  const allowedOrigin = configService.get<string>(
    'cors.allowedOrigin',
    'http://localhost:3000',
  );

  app.enableCors({
    origin: [allowedOrigin],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();
