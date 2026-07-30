import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Step 1 — Read roles metadata from the handler or its parent class.
    const requiredRoles = this.reflector.getAllAndOverride<Array<'admin' | 'lecturer' | 'student'>>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Step 2 — No @Roles() present: pass through.
    // Routes decorated only with @Public() have already returned in JwtAuthGuard.
    // Undecorated routes are caught by the route-audit E2E test (Phase 7).
    if (!requiredRoles || requiredRoles.length === 0) return true;

    // Step 3 — Extract user attached by JwtAuthGuard.
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.user) {
      // Should not happen — JwtAuthGuard always runs first and populates req.user
      // before RolesGuard executes. Guard defensively.
      throw new UnauthorizedException('User context is missing');
    }

    // Step 4 — Role check.
    if (requiredRoles.includes(request.user.role)) return true;

    throw new ForbiddenException('Insufficient role');
  }
}

