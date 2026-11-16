import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import axios from 'axios';
import { createHash } from 'crypto';
import { AuthService } from './auth.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';

jest.mock('bcrypt');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal Express Response mock. */
function buildRes() {
  const res = {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
    json: jest.fn(),
  };
  return res as unknown as import('express').Response;
}

/** A seeded-user shape returned by Prisma. */
const MOCK_USER = {
  userId: 'user-uuid-1',
  username: 'admin',
  password: 'hashed-password',
  isActive: true,
  isTwoFactorEnabled: false,
  role: { roleName: 'admin' },
};

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('AuthService', () => {
  let service: AuthService;
  let prisma: jest.Mocked<PrismaService>;
  let redis: jest.Mocked<RedisService>;
  let jwtService: jest.Mocked<JwtService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn().mockResolvedValue('signed-token'),
          },
        },
        {
          provide: RedisService,
          useValue: {
            set: jest.fn().mockResolvedValue(undefined),
            get: jest.fn(),
            del: jest.fn().mockResolvedValue(undefined),
            exists: jest.fn(),
            ttl: jest.fn().mockResolvedValue(120),
            incr: jest.fn().mockResolvedValue(1),
            expire: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              update: jest.fn(),
            },
          },
        },
        {
          provide: MailService,
          useValue: {
            queueOtpMail: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest
              .fn()
              .mockImplementation((key: string, fallback?: string) => {
                const map: Record<string, string> = {
                  'jwt.secret': 'test-access-secret-min-32-chars-aaaa',
                  'jwt.refreshSecret': 'test-refresh-secret-min-32-chars-bbbb',
                  'jwt.accessExpiresIn': '15m',
                  'jwt.refreshExpiresIn': '7d',
                  'auth.enable2FA': 'true',
                  NODE_ENV: 'test',
                };
                return map[key] ?? fallback ?? null;
              }),
          },
        },
      ],
    }).compile();

    service = module.get(AuthService);
    prisma = module.get(PrismaService);
    redis = module.get(RedisService);
    jwtService = module.get(JwtService);
  });

  // ── login ──────────────────────────────────────────────────────────────────

  describe('login()', () => {
    it('unknown username: throws Invalid credentials (not Found, prevents enumeration)', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      const res = buildRes();
      await expect(
        service.login({ username: 'ghost', password: 'x' }, res),
      ).rejects.toThrow(new UnauthorizedException('Invalid credentials'));
      expect(res.json).not.toHaveBeenCalled();
    });

    it('inactive account: throws Account is inactive', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        isActive: false,
      });
      const res = buildRes();
      await expect(
        service.login({ username: 'admin', password: 'SeedPass@2025' }, res),
      ).rejects.toThrow(new UnauthorizedException('Account is inactive'));
    });

    it('wrong password: throws Invalid credentials', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(MOCK_USER);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      const res = buildRes();
      await expect(
        service.login({ username: 'admin', password: 'wrong' }, res),
      ).rejects.toThrow(new UnauthorizedException('Invalid credentials'));
    });

    it('valid credentials: sets cookies and responds without token in body', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(MOCK_USER);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      const res = buildRes();

      await service.login(
        { username: 'admin', password: 'SeedPass@2025' },
        res,
      );

      expect(redis.set).toHaveBeenCalledWith(
        expect.stringContaining('rt_fingerprint:'),
        expect.any(String),
        expect.any(Number),
      );
      expect(res.cookie).toHaveBeenCalledTimes(2);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Login successful', role: 'admin' }),
      );
      // Token strings must NOT appear in the body
      const body = (res.json as jest.Mock).mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(body).not.toHaveProperty('accessToken');
      expect(body).not.toHaveProperty('refreshToken');
    });

    it('Redis unavailable during fingerprint store: throws 503 ServiceUnavailable', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(MOCK_USER);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      redis.set.mockRejectedValue(new Error('ECONNREFUSED'));
      const res = buildRes();

      await expect(
        service.login({ username: 'admin', password: 'SeedPass@2025' }, res),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(res.cookie).not.toHaveBeenCalled();
    });
  });

  // ── logout ─────────────────────────────────────────────────────────────────

  describe('logout()', () => {
    it('valid AT: blacklists jti, deletes fingerprint, clears cookies', async () => {
      const res = buildRes();
      const now = Math.floor(Date.now() / 1000);
      const exp = now + 600; // 10 min remaining

      await service.logout('my-jti', exp, 'user-uuid-1', res);

      expect(redis.set).toHaveBeenCalledWith(
        'blacklist:my-jti',
        '1',
        expect.any(Number),
      );
      expect(redis.del).toHaveBeenCalledWith('rt_fingerprint:user-uuid-1');
      expect(res.clearCookie).toHaveBeenCalledTimes(2);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Logged out successfully',
      });
    });

    it('already-expired AT: skips blacklist SET (TTL would be 0), still deletes fingerprint', async () => {
      const res = buildRes();
      const expInPast = Math.floor(Date.now() / 1000) - 100;

      await service.logout('old-jti', expInPast, 'user-uuid-1', res);

      expect(redis.set).not.toHaveBeenCalled();
      expect(redis.del).toHaveBeenCalledWith('rt_fingerprint:user-uuid-1');
    });
  });

  // ── refresh ────────────────────────────────────────────────────────────────

  describe('refresh()', () => {
    it('empty refreshToken string: throws Invalid refresh token', async () => {
      const res = buildRes();
      await expect(service.refresh('', res)).rejects.toThrow(
        new UnauthorizedException('Invalid refresh token'),
      );
    });

    it('tampered RT (verifyAsync throws): throws Invalid refresh token', async () => {
      jwtService.signAsync.mockResolvedValue('new-token');
      // verifyAsync is not on jwtService mock by default — override:
      (jwtService as unknown as { verifyAsync: jest.Mock }).verifyAsync = jest
        .fn()
        .mockRejectedValue(new Error('jwt malformed'));
      const res = buildRes();
      await expect(service.refresh('bad-token', res)).rejects.toThrow(
        new UnauthorizedException('Invalid refresh token'),
      );
    });

    it('fingerprint mismatch: throws reuse detected', async () => {
      (jwtService as unknown as { verifyAsync: jest.Mock }).verifyAsync = jest
        .fn()
        .mockResolvedValue({ sub: 'user-uuid-1', jti: 'rt-jti' });
      redis.get.mockResolvedValue('different-fingerprint');
      const res = buildRes();
      await expect(service.refresh('some-valid-rt', res)).rejects.toThrow(
        new UnauthorizedException(
          'Refresh token reuse detected or session expired',
        ),
      );
    });

    it('no stored fingerprint: throws reuse detected (session expired)', async () => {
      (jwtService as unknown as { verifyAsync: jest.Mock }).verifyAsync = jest
        .fn()
        .mockResolvedValue({ sub: 'user-uuid-1', jti: 'rt-jti' });
      redis.get.mockResolvedValue(null);
      const res = buildRes();
      await expect(service.refresh('some-valid-rt', res)).rejects.toThrow(
        new UnauthorizedException(
          'Refresh token reuse detected or session expired',
        ),
      );
    });

    it('inactive user mid-session: throws Invalid refresh token', async () => {
      const rt = 'some-rt-token';
      const fingerprint = createHash('sha256').update(rt).digest('hex');

      (jwtService as unknown as { verifyAsync: jest.Mock }).verifyAsync = jest
        .fn()
        .mockResolvedValue({ sub: 'user-uuid-1', jti: 'rt-jti' });
      redis.get.mockResolvedValue(fingerprint);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        isActive: false,
      });

      const res = buildRes();
      await expect(service.refresh(rt, res)).rejects.toThrow(
        new UnauthorizedException('Invalid refresh token'),
      );
    });

    it('valid RT + matching fingerprint: rotates tokens and sets new cookies', async () => {
      const rt = 'valid-refresh-token';
      const fingerprint = createHash('sha256').update(rt).digest('hex');

      (jwtService as unknown as { verifyAsync: jest.Mock }).verifyAsync = jest
        .fn()
        .mockResolvedValue({ sub: 'user-uuid-1', jti: 'rt-jti' });
      redis.get.mockResolvedValue(fingerprint);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(MOCK_USER);

      const res = buildRes();
      await service.refresh(rt, res);

      expect(redis.set).toHaveBeenCalledWith(
        'rt_fingerprint:user-uuid-1',
        expect.any(String),
        expect.any(Number),
      );
      expect(res.cookie).toHaveBeenCalledTimes(2);
      expect(res.json).toHaveBeenCalledWith({ message: 'Token refreshed' });
    });
  });

  // ---------------------------------------------------------------------------
  // changePassword
  // ---------------------------------------------------------------------------
  describe('changePassword', () => {
    it('successfully changes password when current password matches', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(MOCK_USER);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('new-hashed-password');
      prisma.user.update = jest.fn().mockResolvedValue(MOCK_USER);

      const result = await service.changePassword('user-uuid-1', {
        currentPassword: 'old-password',
        newPassword: 'new-password-123',
      });

      expect(result).toEqual({ message: 'Password changed successfully' });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { userId: 'user-uuid-1' },
        data: {
          password: 'new-hashed-password',
          passwordChangedAt: expect.any(Date),
          mustChangePassword: false,
        },
      });
    });

    it('throws BadRequestException when current password does not match', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(MOCK_USER);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.changePassword('user-uuid-1', {
          currentPassword: 'wrong-password',
          newPassword: 'new-password-123',
        }),
      ).rejects.toThrow('Current password is incorrect');
    });

    it('throws UnauthorizedException when user does not exist or is inactive', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.changePassword('non-existent-user', {
          currentPassword: 'any-password',
          newPassword: 'new-password-123',
        }),
      ).rejects.toThrow('User not found or inactive');
    });
  });

  // ── forgotPassword 24h limit ───────────────────────────────────────────────

  describe('forgotPassword() daily limit', () => {
    it('throws BadRequestException when user exceeded 24-hour daily reset limit', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(MOCK_USER);
      (redis.get as jest.Mock).mockImplementation((key: string) => {
        if (key.includes('pwd_reset_daily_count:')) return Promise.resolve('5');
        return Promise.resolve(null);
      });
      (redis.ttl as jest.Mock).mockResolvedValue(7200);

      await expect(
        service.forgotPassword({ identifier: 'admin@eiu.edu.vn' }),
      ).rejects.toThrow('Bạn đã đạt giới hạn đổi mật khẩu qua OTP tối đa');
    });
  });

  // ── toggle2FA ──────────────────────────────────────────────────────────────

  describe('toggle2FA()', () => {
    it('enables 2FA for admin -> returns isTwoFactorEnabled: true', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(MOCK_USER);
      (prisma.user.update as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        isTwoFactorEnabled: true,
      });

      const result = await service.toggle2FA('user-uuid-1', true);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { userId: 'user-uuid-1' },
        data: { isTwoFactorEnabled: true },
      });
      expect(result.isTwoFactorEnabled).toBe(true);
      expect(result.message).toContain('kích hoạt');
    });

    it('disables 2FA -> returns isTwoFactorEnabled: false', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        isTwoFactorEnabled: true,
      });
      (prisma.user.update as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        isTwoFactorEnabled: false,
      });

      const result = await service.toggle2FA('user-uuid-1', false);

      expect(result.isTwoFactorEnabled).toBe(false);
      expect(result.message).toContain('tắt');
    });

    it('student account -> throws ForbiddenException', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        role: { roleName: 'student' },
      });

      await expect(service.toggle2FA('user-uuid-1', true)).rejects.toThrow(
        '2FA toggle is only available for admin and lecturer accounts',
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('user not found -> throws UnauthorizedException', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.toggle2FA('non-existent', true)).rejects.toThrow(
        'User not found or inactive',
      );
    });
  });

  // ── login() per-user isTwoFactorEnabled ────────────────────────────────────

  describe('login() with isTwoFactorEnabled', () => {
    it('admin with isTwoFactorEnabled=true -> triggers OTP flow', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        isTwoFactorEnabled: true,
        email: 'admin@eiu.edu.vn',
        fullName: 'Admin Test',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      const res = buildRes();

      await service.login(
        { username: 'admin', password: 'SeedPass@2025' },
        res,
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ requires2FA: true }),
      );
      // Cookies must NOT be set yet — waiting for OTP
      expect(res.cookie).not.toHaveBeenCalled();
    });

    it('admin with isTwoFactorEnabled=false -> skips OTP, logs in directly', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        isTwoFactorEnabled: false,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      const res = buildRes();

      await service.login(
        { username: 'admin', password: 'SeedPass@2025' },
        res,
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Login successful', role: 'admin' }),
      );
      expect(res.cookie).toHaveBeenCalledTimes(2);
    });
  });

  // ── Long-lived token persistence (rememberMe & Google) ───────────────────────

  describe('Long-lived token persistence (rememberMe & Google)', () => {
    const ONE_HUNDRED_EIGHTY_DAYS_S = 180 * 24 * 60 * 60;
    const ONE_HUNDRED_EIGHTY_DAYS_MS = ONE_HUNDRED_EIGHTY_DAYS_S * 1000;
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;

    it('login with rememberMe=true issues 180-day refresh token, 180-day Redis fingerprint, and 180-day cookie maxAge', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(MOCK_USER);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      const res = buildRes();

      await service.login(
        { username: 'admin', password: 'SeedPass@2025', rememberMe: true },
        res,
      );

      expect(jwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: MOCK_USER.userId,
          authMethod: 'PASSWORD',
          rememberMe: true,
        }),
        expect.objectContaining({
          expiresIn: '180d',
        }),
      );

      expect(redis.set).toHaveBeenCalledWith(
        `rt_fingerprint:${MOCK_USER.userId}`,
        expect.any(String),
        ONE_HUNDRED_EIGHTY_DAYS_S,
      );

      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        'signed-token',
        expect.objectContaining({ maxAge: ONE_DAY_MS }),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'signed-token',
        expect.objectContaining({ maxAge: ONE_HUNDRED_EIGHTY_DAYS_MS }),
      );
    });

    it('googleLogin issues 180-day refresh token, 180-day Redis fingerprint, and 180-day cookie maxAge', async () => {
      jest.spyOn(axios, 'get').mockResolvedValueOnce({
        data: {
          email: 'student.test@eiu.edu.vn',
          picture: 'https://example.com/avatar.jpg',
        },
      });

      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...MOCK_USER,
        email: 'student.test@eiu.edu.vn',
        avatarUrl: 'https://example.com/existing.jpg',
        role: { roleName: 'student' },
      });
      (prisma as any).$queryRaw = jest
        .fn()
        .mockResolvedValue([{ has_face_data: true }]);

      const res = buildRes();
      await service.googleLogin({ token: 'google-oauth-token' }, res);

      expect(jwtService.signAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: MOCK_USER.userId,
          authMethod: 'GOOGLE',
          rememberMe: true,
        }),
        expect.objectContaining({
          expiresIn: '180d',
        }),
      );

      expect(redis.set).toHaveBeenCalledWith(
        `rt_fingerprint:${MOCK_USER.userId}`,
        expect.any(String),
        ONE_HUNDRED_EIGHTY_DAYS_S,
      );

      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        'signed-token',
        expect.objectContaining({ maxAge: ONE_DAY_MS }),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'signed-token',
        expect.objectContaining({ maxAge: ONE_HUNDRED_EIGHTY_DAYS_MS }),
      );
    });

    it('refresh() preserves 180-day TTL and cookie maxAge when refreshing a rememberMe or GOOGLE session', async () => {
      const rt = 'valid-google-refresh-token';
      const fingerprint = createHash('sha256').update(rt).digest('hex');

      (jwtService as unknown as { verifyAsync: jest.Mock }).verifyAsync = jest
        .fn()
        .mockResolvedValue({
          sub: 'user-uuid-1',
          jti: 'rt-jti',
          authMethod: 'GOOGLE',
          rememberMe: true,
        });
      redis.get.mockResolvedValue(fingerprint);
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(MOCK_USER);

      const res = buildRes();
      await service.refresh(rt, res);

      expect(redis.set).toHaveBeenCalledWith(
        'rt_fingerprint:user-uuid-1',
        expect.any(String),
        ONE_HUNDRED_EIGHTY_DAYS_S,
      );
      expect(res.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'signed-token',
        expect.objectContaining({ maxAge: ONE_HUNDRED_EIGHTY_DAYS_MS }),
      );
    });
  });

  // Keep jwtService in scope so jest tracks it
  afterAll(() => {
    expect(jwtService).toBeDefined();
  });
});
