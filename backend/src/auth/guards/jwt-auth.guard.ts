import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { RedisService } from '../../redis/redis.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { JwtPayload } from '../types/jwt-payload.interface';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const contextType = context.getType<'http' | 'ws' | string>();

    // Step 1 — Context type check (allowlist approach — fail closed for unknowns).
    if (contextType === 'ws') {
      // TODO (SECURITY): This is a deliberate placeholder for future WebSocket gateway support.
      // The project currently has no WebSocket gateways, so this branch is never reached in
      // production. When gateways are added, this `return true` MUST be replaced with real
      // per-message authentication and `handleConnection()` connection-level auth.
      // Leaving `return true` in place once real gateways exist is a fail-open security defect.
      return true;
    }

    if (contextType !== 'http') {
      throw new UnauthorizedException('Unsupported execution context');
    }

    // Step 2 — Public route check.
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();

    // Step 3 — Token extraction (HttpOnly cookie or Authorization Bearer header).
    const token =
      request.cookies?.['access_token'] ??
      this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('No token provided');
    }


    // Step 4 — JWT signature and expiry verification.
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.get<string>('jwt.secret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    // Step 5 — Redis blacklist check.
    // Errors propagate intentionally — if Redis is unavailable the guard fails closed (401).
    const isRevoked = await this.redisService.exists(
      `blacklist:${payload.jti}`,
    );
    if (isRevoked) {
      throw new UnauthorizedException('Token has been revoked');
    }

    // Step 6 — Attach user to request.
    request.user = {
      sub: payload.sub,
      role: payload.role,
      jti: payload.jti,
      exp: payload.exp,
    };

    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}

