import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser') as typeof import('cookie-parser');
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { CustomValidationPipe } from './common/pipes/validation.pipe';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  // Enable body parsers with 10MB limit for JSON (e.g. face check-in base64) and urlencoded
  app.use(json({ limit: '10mb' }));
  app.use(urlencoded({ extended: true, limit: '10mb' }));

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
  const allowedOriginStr = configService.get<string>(
    'cors.allowedOrigin',
    'http://localhost:3000',
  );

  const allowedOrigins = allowedOriginStr.split(',').map((o) => o.trim());

  app.enableCors({
    origin: allowedOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  // ── Swagger API Documentation Configuration ───────────────────────────
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Smart Attendance System API')
    .setDescription(
      'High-performance backend API documentation for Smart Attendance System featuring Biometric Face Registration, Geofencing, and Automated Attendance Pipeline.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter JWT Access Token',
        in: 'header',
      },
      'bearer', // Security name referenced in @ApiBearerAuth('bearer')
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true, // Keep token across browser refreshes
    },
  });

  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  console.log(`🚀 Application running on: http://localhost:${port}`);
  console.log(
    `📚 Swagger documentation available at: http://localhost:${port}/api/docs`,
  );
}
bootstrap();
