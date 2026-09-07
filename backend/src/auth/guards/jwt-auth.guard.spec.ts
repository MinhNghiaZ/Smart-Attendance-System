import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RedisService } from '../../redis/redis.service';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal ExecutionContext mock that covers http / ws / unknown. */
function buildCtx(
  type: string,
  cookies: Record<string, string> = {},
): ExecutionContext {
  return {
    getType: () => type,
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ cookies, user: undefined }),
    }),
  } as unknown as ExecutionContext;
}

/** Build a ctx that is decorated @Public(). */
function buildPublicCtx(): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: jest.fn(),
    getClass: jest.fn(),
    switchToHttp: () => ({
      getRequest: () => ({ cookies: {}, user: undefined }),
    }),
  } as unknown as ExecutionContext;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: jest.Mocked<JwtService>;
  let redisService: jest.Mocked<RedisService>;
  let configService: jest.Mocked<ConfigService>;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAuthGuard,
        {
          provide: JwtService,
          useValue: { verifyAsync: jest.fn() },
        },
        {
          provide: RedisService,
          useValue: { exists: jest.fn() },
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('test-secret') },
        },
        {
          provide: Reflector,
          useValue: { getAllAndOverride: jest.fn() },
        },
      ],
    }).compile();

    guard = module.get(JwtAuthGuard);
    jwtService = module.get(JwtService);
    redisService = module.get(RedisService);
    configService = module.get(ConfigService);
    reflector = module.get(Reflector);
  });

  // ── Context type checks ────────────────────────────────────────────────────

  it('WS context: rejects with UnauthorizedException (fail closed)', async () => {
    const ctx = buildCtx('ws');
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException('WebSocket authentication is not implemented'),
    );
    expect(redisService.exists).not.toHaveBeenCalled();
  });

  it('Unknown context: throws UnauthorizedException', async () => {
    const ctx = buildCtx('rpc');
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException('Unsupported execution context'),
    );
  });

  // ── Public route ───────────────────────────────────────────────────────────

  it('@Public() route: returns true without touching Redis', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    const ctx = buildPublicCtx();
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    expect(redisService.exists).not.toHaveBeenCalled();
  });

  // ── Token extraction ───────────────────────────────────────────────────────

  it('No access_token cookie: throws UnauthorizedException', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = buildCtx('http', {});
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException('No token provided'),
    );
  });

  // ── JWT verification ───────────────────────────────────────────────────────

  it('Malformed JWT: throws UnauthorizedException', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockRejectedValue(new Error('jwt malformed'));
    const ctx = buildCtx('http', { access_token: 'bad-token' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException('Invalid or expired token'),
    );
    expect(redisService.exists).not.toHaveBeenCalled();
  });

  it('Expired JWT: throws UnauthorizedException', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));
    const ctx = buildCtx('http', { access_token: 'expired-token' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException('Invalid or expired token'),
    );
  });

  // ── Redis blacklist check ──────────────────────────────────────────────────

  it('Blacklisted token jti: throws UnauthorizedException', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      role: 'admin',
      jti: 'revoked-jti',
      iat: 1000,
      exp: 2000,
    });
    redisService.exists.mockResolvedValue(true);
    const ctx = buildCtx('http', { access_token: 'valid-but-revoked' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException('Token has been revoked'),
    );
    expect(redisService.exists).toHaveBeenCalledWith('blacklist:revoked-jti');
  });

  // ── Happy path ─────────────────────────────────────────────────────────────

  it('Valid token, not blacklisted: returns true and populates req.user', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const payload = {
      sub: 'user-1',
      role: 'admin' as const,
      jti: 'valid-jti',
      iat: 1000,
      exp: 9999,
    };
    jwtService.verifyAsync.mockResolvedValue(payload);
    redisService.exists.mockResolvedValue(false);

    const request = {
      cookies: { access_token: 'good-token' },
      user: undefined,
    };
    const ctx = {
      getType: () => 'http',
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toEqual({
      sub: 'user-1',
      role: 'admin',
      jti: 'valid-jti',
      exp: 9999,
    });
  });

  // ── Fail-closed: Redis error ───────────────────────────────────────────────

  it('Redis unavailable during blacklist check: throws (fail-closed)', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      role: 'admin',
      jti: 'some-jti',
      iat: 1000,
      exp: 9999,
    });
    redisService.exists.mockRejectedValue(new Error('ECONNREFUSED'));
    const ctx = buildCtx('http', { access_token: 'good-token' });
    // Error must propagate — guard must NOT swallow it and return true.
    await expect(guard.canActivate(ctx)).rejects.toThrow('ECONNREFUSED');
  });

  // Keep configService in scope so the mock is checked as used
  afterAll(() => {
    expect(configService).toBeDefined();
  });
});
