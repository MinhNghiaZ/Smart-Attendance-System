import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { StringValue } from 'ms';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { MailModule } from '../mail/mail.module';

/**
 * AuthModule — owns the authentication lifecycle.
 *
 * DatabaseModule and RedisModule are both @Global(), so PrismaService and
 * RedisService are injected automatically without explicit imports here.
 *
 * JwtModule is registered with registerAsync so the secret is read from
 * ConfigService at startup, never hardcoded.
 *
 * JwtModule is exported so future WebSocket gateways can inject JwtService
 * for connection-level authentication without re-registering the module.
 */
@Module({
  imports: [
    ConfigModule,
    MailModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret'),
        signOptions: {
          // ConfigService returns string; cast is safe — values are validated as
          // duration strings by EnvironmentVariables in env.validation.ts.
          expiresIn: configService.get<string>(
            'jwt.accessExpiresIn',
            '15m',
          ) as StringValue,
        },
        global: true,
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard],
  exports: [JwtAuthGuard, JwtModule],
})
export class AuthModule {}
