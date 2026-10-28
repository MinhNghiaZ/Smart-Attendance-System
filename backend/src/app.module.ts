import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { BullModule } from '@nestjs/bullmq';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AiClientModule } from './ai-client/ai-client.module';
import { AttendanceModule } from './attendance/attendance.module';
import { AuthModule } from './auth/auth.module';
import { BiometricsModule } from './biometrics/biometrics.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import configuration from './config/configuration';
import { validateEnv } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { FaceRecognitionModule } from './face-recognition/face-recognition.module';
import { GeofencingModule } from './geofencing/geofencing.module';
import { RedisModule } from './redis/redis.module';
import { NetworkModule } from './network/network.module';
import { UsersModule } from './users/users.module';
import { RoomsModule } from './rooms/rooms.module';
import { SubjectsModule } from './subjects/subjects.module';
import { SemestersModule } from './semesters/semesters.module';
import { ClassSectionsModule } from './class-sections/class-sections.module';
import { SectionSchedulesModule } from './section-schedules/section-schedules.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { JobsModule } from './jobs/jobs.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { DisputesModule } from './disputes/disputes.module';
import { MailModule } from './mail/mail.module';
import { AcceptLanguageResolver, I18nModule } from 'nestjs-i18n';

import * as path from 'path';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnv,
    }),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        prefix: 'smart-attendance',
        connection: {
          host: config.get<string>('redis.host', 'localhost'),
          port: config.get<number>('redis.port', 6379),
          password:
            config.get<string | undefined>('redis.password') ?? undefined,
        },
      }),
    }),
    // Global rate limiting — permissive default.
    // THROTTLE_LIMIT / THROTTLE_TTL_MS env vars allow overriding per environment.
    // In test, set THROTTLE_LIMIT=1000 to avoid hitting the limit during E2E suites.
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: config.get<number>('throttle.ttl', 60_000),
            limit: config.get<number>('throttle.limit', 100),
          },
        ],
      }),
    }),
    DatabaseModule,
    RedisModule,
    NetworkModule,
    GeofencingModule,
    AiClientModule,
    FaceRecognitionModule,
    AttendanceModule,
    BiometricsModule,
    AuthModule,
    UsersModule,
    RoomsModule,
    SubjectsModule,
    SemestersModule,
    ClassSectionsModule,
    SectionSchedulesModule,
    DashboardModule,
    MailModule,
    JobsModule,
    AuditLogsModule,
    DisputesModule,
    I18nModule.forRoot({
      fallbackLanguage: 'vi',
      loaderOptions: {
        path: path.join(__dirname, 'i18n'),
        watch: true,
      },
      resolvers: [new AcceptLanguageResolver()],
    }),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Guard declaration order determines execution order:
    // 1. ThrottlerGuard  — rate limiting (runs first)
    // 2. JwtAuthGuard    — authentication
    // 3. RolesGuard      — authorization
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
