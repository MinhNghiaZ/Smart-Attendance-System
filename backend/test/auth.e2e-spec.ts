/**
 * Authentication Flows E2E Spec — T7.5
 *
 * Tests the complete login → access-protected-route → logout → revocation
 * and the refresh token rotation / replay detection cycles.
 *
 * Requires live PostgreSQL + Redis (docker compose up -d).
 * Uses the seeded admin account: username=admin, password=SeedPass@2025
 */

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import supertest from 'supertest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { CustomValidationPipe } from '../src/common/pipes/validation.pipe';

const VALID_CREDENTIALS = { username: 'admin', password: 'SeedPass@2025' };

/** Extract a named cookie value from a supertest response. */
function extractCookie(
  res: supertest.Response,
  name: string,
): string | undefined {
  const setCookieHeader = res.headers['set-cookie'] as
    | string[]
    | string
    | undefined;
  if (!setCookieHeader) return undefined;
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [setCookieHeader];
  const match = cookies.find((c) => c.startsWith(`${name}=`));
  if (!match) return undefined;
  return match.split(';')[0].split('=').slice(1).join('=');
}

/** Build a cookie header string from cookie names and values. */
function cookieHeader(pairs: Array<[string, string]>): string {
  return pairs.map(([k, v]) => `${k}=${v}`).join('; ');
}

describe('Auth Flows (E2E)', () => {
  let app: INestApplication;
  // supertest() returns an agent-like object; use ReturnType to avoid type mismatch
  let server: ReturnType<typeof supertest>;

  beforeAll(async () => {
    // Clear Redis throttle counters so the login rate limit (5/60s)
    // does not block sequential login calls during the E2E suite.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const IORedis = require('ioredis') as typeof import('ioredis');
    const redisClient = new IORedis.default({
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      password: process.env.REDIS_PASSWORD,
      lazyConnect: true,
    });
    await redisClient.connect();
    const keys = await redisClient.keys('throttler:*');
    if (keys.length > 0) await redisClient.del(...keys);
    await redisClient.quit();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(new CustomValidationPipe());
    app.use(cookieParser());
    await app.init();
    server = supertest(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
  });

  // ── Login ──────────────────────────────────────────────────────────────────

  describe('POST /auth/login', () => {
    it('empty body: returns 400 (ValidationPipe)', async () => {
      const res = await server.post('/auth/login').send({});
      expect(res.status).toBe(400);
    });

    it('wrong password: returns 401 Invalid credentials', async () => {
      const res = await server
        .post('/auth/login')
        .send({ username: 'admin', password: 'wrong' });
      expect(res.status).toBe(401);
      expect((res.body as Record<string, unknown>).error).toMatchObject({
        message: 'Invalid credentials',
      });
    });

    it('valid credentials: returns 200 with both cookies set', async () => {
      const res = await server.post('/auth/login').send(VALID_CREDENTIALS);
      expect(res.status).toBe(200);

      const at = extractCookie(res, 'access_token');
      const rt = extractCookie(res, 'refresh_token');
      expect(at).toBeDefined();
      expect(rt).toBeDefined();

      // Tokens must NOT appear in the response body
      const body = res.body as Record<string, unknown>;
      expect(body).not.toHaveProperty('accessToken');
      expect(body).not.toHaveProperty('refreshToken');
      expect(body).toMatchObject({
        message: 'Login successful',
        role: 'admin',
      });
    });
  });

  // ── Full login → protected route → logout → revocation cycle ──────────────

  describe('Login → Logout → Revocation', () => {
    it('logs in, accesses logout (protected), then is rejected with revoked token', async () => {
      // 1. Login
      const loginRes = await server.post('/auth/login').send(VALID_CREDENTIALS);
      expect(loginRes.status).toBe(200);
      const at = extractCookie(loginRes, 'access_token')!;
      expect(at).toBeDefined();

      // 2. Logout with the valid AT
      const logoutRes = await server
        .post('/auth/logout')
        .set('Cookie', cookieHeader([['access_token', at]]));
      expect(logoutRes.status).toBe(200);
      expect((logoutRes.body as Record<string, unknown>).message).toBe(
        'Logged out successfully',
      );

      // 3. Attempt to use the same (now-blacklisted) AT
      const reuseRes = await server
        .post('/auth/logout')
        .set('Cookie', cookieHeader([['access_token', at]]));
      expect(reuseRes.status).toBe(401);
      expect((reuseRes.body as Record<string, unknown>).error).toMatchObject({
        message: 'Token has been revoked',
      });
    });
  });

  // ── Refresh token rotation + replay detection ──────────────────────────────

  describe('POST /auth/refresh', () => {
    it('no refresh_token cookie: returns 401', async () => {
      const res = await server.post('/auth/refresh').send();
      expect(res.status).toBe(401);
    });

    it('valid RT: returns 200 with new cookies', async () => {
      // Login to get a refresh token
      const loginRes = await server.post('/auth/login').send(VALID_CREDENTIALS);
      expect(loginRes.status).toBe(200);
      const rt = extractCookie(loginRes, 'refresh_token')!;
      expect(rt).toBeDefined();

      // Refresh
      const refreshRes = await server
        .post('/auth/refresh')
        .set('Cookie', cookieHeader([['refresh_token', rt]]));
      expect(refreshRes.status).toBe(200);
      expect((refreshRes.body as Record<string, unknown>).message).toBe(
        'Token refreshed',
      );

      // New cookies must be issued
      const newAt = extractCookie(refreshRes, 'access_token');
      const newRt = extractCookie(refreshRes, 'refresh_token');
      expect(newAt).toBeDefined();
      expect(newRt).toBeDefined();
    });

    it('replay of old RT after rotation: returns 401 reuse detected', async () => {
      // Use a separate seed user to avoid fingerprint conflicts with other tests.
      const lecCredentials = {
        username: 'lec_nguyen',
        password: 'SeedPass@2025',
      };

      // 1. Login as lecturer
      const loginRes = await server.post('/auth/login').send(lecCredentials);
      expect(loginRes.status).toBe(200);
      const oldRt = extractCookie(loginRes, 'refresh_token')!;
      expect(oldRt).toBeDefined();

      // 2. Rotate tokens (consuming oldRt)
      const refreshRes = await server
        .post('/auth/refresh')
        .set('Cookie', cookieHeader([['refresh_token', oldRt]]));
      expect(refreshRes.status).toBe(200);

      // 3. Replay the OLD RT — must be rejected
      const replayRes = await server
        .post('/auth/refresh')
        .set('Cookie', cookieHeader([['refresh_token', oldRt]]));
      expect(replayRes.status).toBe(401);
      expect((replayRes.body as Record<string, unknown>).error).toMatchObject({
        message: 'Refresh token reuse detected or session expired',
      });
    });
  });

  // ── Guard fail-closed ──────────────────────────────────────────────────────

  describe('JwtAuthGuard — fail-closed', () => {
    it('protected route without any cookie: returns 401', async () => {
      const res = await server.post('/auth/logout').send();
      expect(res.status).toBe(401);
    });

    it('protected route with invalid token: returns 401', async () => {
      const res = await server
        .post('/auth/logout')
        .set('Cookie', 'access_token=invalid.token.value');
      expect(res.status).toBe(401);
    });
  });
});
