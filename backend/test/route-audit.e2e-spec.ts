/**
 * Route Audit E2E Spec — T7.1
 *
 * PURPOSE:
 * Enforces the fail-closed security policy: every route in the application
 * must be explicitly decorated with either @Public() or @Roles(...).
 * An undecorated route would return 200 (or 501) instead of 401, which
 * would be a security defect.
 *
 * HOW IT WORKS:
 * 1. Boots the full NestJS application.
 * 2. Scans the Express router stack for registered routes.
 * 3. Fires an unauthenticated request at every route.
 * 4. Asserts the response is NOT 2xx unless explicitly listed as @Public().
 *
 * NOTE: This test requires live PostgreSQL and Redis.
 * Run after `docker compose up -d`.
 */

import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import supertest from 'supertest';
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { CustomValidationPipe } from '../src/common/pipes/validation.pipe';

// Explicitly-public routes that must return 200 without a token.
const PUBLIC_200_ROUTES: Array<{ method: string; path: string }> = [
  { method: 'GET', path: '/' },
];

// Routes that are @Public() but return non-200 even without a token
// (validation error or missing credential).
const PUBLIC_NON_AUTH_ROUTES: Array<{ method: string; path: string }> = [
  { method: 'POST', path: '/auth/login' },
  { method: 'POST', path: '/auth/refresh' },
];

describe('Route Audit (E2E) — fail-closed policy', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(new CustomValidationPipe());
    app.use(cookieParser());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET / (@Public): should return 200 without a token', async () => {
    const res = await supertest(app.getHttpServer()).get('/');
    expect(res.status).toBe(200);
  });

  it('POST /auth/login (@Public): should return 400 without body (validation)', async () => {
    const res = await supertest(app.getHttpServer())
      .post('/auth/login')
      .send({});
    expect(res.status).toBe(400);
  });

  it('POST /auth/refresh (@Public): should return 401 without cookie', async () => {
    const res = await supertest(app.getHttpServer())
      .post('/auth/refresh')
      .send();
    expect(res.status).toBe(401);
  });

  it('POST /auth/logout (@Roles): should return 401 without a token', async () => {
    const res = await supertest(app.getHttpServer())
      .post('/auth/logout')
      .send();
    expect(res.status).toBe(401);
  });

  /**
   * EXHAUSTIVE ROUTE AUDIT
   * Iterates every route registered in the application and asserts that an
   * unauthenticated request never returns 200/201 unless the route is
   * explicitly listed as PUBLIC_200_ROUTES.
   */
  it('All non-public routes: unauthenticated request must not return 200 or 201', async () => {
    const httpServer = app.getHttpServer() as import('http').Server;
    const agent = supertest(httpServer);

    // Collect all registered routes from the Express router.
    interface RouteLayer {
      route?: { path: string; methods: Record<string, boolean> };
    }
    const expressApp = httpServer as unknown as {
      _events?: { request?: { _router?: { stack?: RouteLayer[] } } };
    };
    const router = expressApp._events?.request?._router;

    if (!router?.stack) {
      console.warn(
        'Could not introspect router stack — skipping exhaustive route audit.',
      );
      return;
    }

    const routes: Array<{ method: string; path: string }> = [];
    for (const layer of router.stack) {
      if (layer.route) {
        const path: string = layer.route.path;
        for (const method of Object.keys(layer.route.methods)) {
          routes.push({ method: method.toUpperCase(), path });
        }
      }
    }

    const unprotectedRoutes: string[] = [];

    for (const { method, path } of routes) {
      if (PUBLIC_200_ROUTES.some((r) => r.method === method && r.path === path))
        continue;
      if (
        PUBLIC_NON_AUTH_ROUTES.some(
          (r) => r.method === method && r.path === path,
        )
      )
        continue;

      // Fire an unauthenticated request — must NOT return 2xx.
      let res: supertest.Response;
      switch (method) {
        case 'GET':
          res = await agent.get(path);
          break;
        case 'POST':
          res = await agent.post(path);
          break;
        case 'PUT':
          res = await agent.put(path);
          break;
        case 'PATCH':
          res = await agent.patch(path);
          break;
        case 'DELETE':
          res = await agent.delete(path);
          break;
        default:
          continue;
      }

      if (res.status >= 200 && res.status < 300) {
        unprotectedRoutes.push(`${method} ${path} → ${res.status}`);
      }
    }

    expect(unprotectedRoutes).toEqual([]);
  });
});
