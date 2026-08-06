import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { RolesGuard } from './roles.guard';

/** Build a minimal http ExecutionContext with optional req.user */
function buildCtx(
  requiredRoles: string[] | undefined,
  reflector: jest.Mocked<Reflector>,
  user?: {
    sub: string;
    role: 'admin' | 'lecturer' | 'student';
    jti: string;
    exp: number;
  },
): ExecutionContext {
  reflector.getAllAndOverride.mockReturnValue(requiredRoles);
  const request = { user };
  return {
    getType: () => 'http',
    getHandler: jest.fn(),
    getClass: jest.fn(),
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesGuard,
        {
          provide: Reflector,
          useValue: { getAllAndOverride: jest.fn() },
        },
      ],
    }).compile();

    guard = module.get(RolesGuard);
    reflector = module.get(Reflector);
  });

  it('No @Roles metadata: returns true (pass-through)', () => {
    const ctx = buildCtx(undefined, reflector, undefined);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('Empty @Roles([]): returns true (pass-through)', () => {
    const ctx = buildCtx([], reflector, undefined);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('User role matches required role: returns true', () => {
    const ctx = buildCtx(['admin'], reflector, {
      sub: 'u1',
      role: 'admin',
      jti: 'j1',
      exp: 9999,
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('User role in multi-role list: returns true', () => {
    const ctx = buildCtx(['admin', 'lecturer'], reflector, {
      sub: 'u1',
      role: 'lecturer',
      jti: 'j1',
      exp: 9999,
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('User role NOT in required roles: throws ForbiddenException', () => {
    const ctx = buildCtx(['admin'], reflector, {
      sub: 'u1',
      role: 'student',
      jti: 'j1',
      exp: 9999,
    });
    expect(() => guard.canActivate(ctx)).toThrow(
      new ForbiddenException('Insufficient role'),
    );
  });

  it('req.user missing on protected route: throws UnauthorizedException', () => {
    const ctx = buildCtx(['admin'], reflector, undefined);
    expect(() => guard.canActivate(ctx)).toThrow(
      new UnauthorizedException('User context is missing'),
    );
  });
});
