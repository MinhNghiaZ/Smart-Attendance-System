import { test, expect, APIRequestContext, BrowserContext } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'SeedPass@2025';

interface RoleCookies {
  name: string;
  value: string;
  domain: string;
  path: string;
}

const cookieCache: Record<string, RoleCookies[]> = {};

/**
 * Helper: Log in once via API per username and cache the Set-Cookie headers
 * so UI tests across all routes don't trip the /auth/login rate limiter.
 */
async function authenticateRole(
  request: APIRequestContext,
  context: BrowserContext,
  username: string,
): Promise<void> {
  if (!cookieCache[username]) {
    const randomIp = `10.88.${Math.floor(Math.random() * 200) + 1}.${Math.floor(Math.random() * 200) + 1}`;
    const res = await request.post(`${BASE_URL}/api/auth/login`, {
      headers: {
        'X-Forwarded-For': randomIp,
      },
      data: {
        username,
        password: SEED_PASSWORD,
        rememberMe: true,
      },
    });
    expect(res.status(), `Login failed for ${username}`).toBe(200);

    const setCookies = res
      .headersArray()
      .filter((h) => h.name.toLowerCase() === 'set-cookie')
      .map((h) => h.value);

    const parsed: RoleCookies[] = [];
    for (const raw of setCookies) {
      const [nameVal] = raw.split(';');
      const eqIdx = nameVal.indexOf('=');
      if (eqIdx > 0) {
        parsed.push({
          name: nameVal.slice(0, eqIdx).trim(),
          value: nameVal.slice(eqIdx + 1).trim(),
          domain: 'localhost',
          path: '/',
        });
      }
    }
    cookieCache[username] = parsed;
  }

  await context.addCookies(cookieCache[username]);
}

test.describe('Smart Attendance System — Full E2E UI Suite (All 3 Roles)', () => {
  // ── 1. Auth Guard, Login Validation, Error Codes & Bilingual UI ────────────

  test.describe('1. Auth Guard, Login Validation & Error Pages', () => {
    test('Unauthenticated access to /admin, /lecturer, /student redirects to /login?redirect=...', async ({
      page,
    }) => {
      await page.goto('/admin/dashboard');
      await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin%2Fdashboard/);

      await page.goto('/lecturer/dashboard');
      await expect(page).toHaveURL(/\/login\?redirect=%2Flecturer%2Fdashboard/);

      await page.goto('/student/dashboard');
      await expect(page).toHaveURL(/\/login\?redirect=%2Fstudent%2Fdashboard/);
    });

    test('/login renders form, toggles VI/EN language, validates empty inputs, and displays INVALID_CREDENTIALS & ACCOUNT_LOCKED errors', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/login');

      // Verify brand header and inputs
      await expect(page.locator('text=Smart Attendance').first()).toBeVisible();
      const usernameInput = page.locator('input[type="text"]').first();
      const passwordInput = page.locator('input[type="password"]').first();
      const submitBtn = page.locator('button[type="submit"]');

      await expect(usernameInput).toBeVisible();
      await expect(passwordInput).toBeVisible();

      // 1. Empty form submission -> client-side Zod validation errors
      await submitBtn.click();
      await expect(
        page.locator('p.text-red-500').first(),
      ).toBeVisible();
      await expect(
        page.locator('p.text-red-500').nth(1),
      ).toBeVisible();

      // 2. Toggle Language switch button (VI <-> EN)
      const langBtn = page.locator('button[aria-label="Đổi ngôn ngữ"]');
      await expect(langBtn).toBeVisible();
      await langBtn.click();

      // 3. Test INVALID_CREDENTIALS (401) error toast rendering
      await page.route('**/auth/login', async (route) => {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 401,
            error: {
              code: 'INVALID_CREDENTIALS',
              message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
            },
          }),
        });
      });

      await usernameInput.fill('wrong_user');
      await passwordInput.fill('WrongPass123');
      await submitBtn.click();
      await expect(
        page
          .locator('div')
          .filter({ hasText: /không chính xác|Invalid|credentials|incorrect/i })
          .first(),
      ).toBeVisible();

      // 4. Test ACCOUNT_LOCKED (403) error toast rendering
      await page.unroute('**/auth/login');
      await page.route('**/auth/login', async (route) => {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 403,
            error: {
              code: 'ACCOUNT_LOCKED',
              message: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
            },
          }),
        });
      });

      await submitBtn.click();
      await expect(
        page.locator('div').filter({ hasText: /khóa|locked/i }).first(),
      ).toBeVisible();
    });

    test('/unauthorized renders 403 Forbidden shield and navigation actions', async ({
      page,
    }) => {
      await page.goto('/unauthorized');
      await expect(page.locator('text=403 — Forbidden')).toBeVisible();
      const loginLink = page.locator('a[href="/login"]');
      await expect(loginLink).toBeVisible();
    });
  });

  // ── 2. Role 1: Admin Desktop UI (1280x800) ─────────────────────────────────

  test.describe('2. Role: Admin Desktop UI (1280x800)', () => {
    test('Renders all 9 Admin screens (/dashboard, /users, /subjects, /rooms, /network, /classes, /setup-class, /logs, /settings)', async ({
      page,
      context,
      request,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await authenticateRole(request, context, 'admin');

      const adminRoutes = [
        '/admin/dashboard',
        '/admin/users',
        '/admin/subjects',
        '/admin/rooms',
        '/admin/network',
        '/admin/classes',
        '/admin/setup-class',
        '/admin/logs',
        '/admin/settings',
      ];

      for (const route of adminRoutes) {
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect(response?.status(), `HTTP status on ${route}`).toBeLessThan(400);
        await expect(page).toHaveURL(new RegExp(route.replace('/', '\\/')));

        // Ensure layout main content renders without unhandled runtime crash
        await expect(page.locator('body')).not.toContainText(
          'Application error: a client-side exception has occurred',
        );
        const visibleButtons = await page.locator('button, a').count();
        expect(visibleButtons, `Interactive elements on ${route}`).toBeGreaterThan(2);
      }
    });
  });

  // ── 3. Role 2: Lecturer Desktop UI (1280x800) ──────────────────────────────

  test.describe('3. Role: Lecturer Desktop UI (1280x800)', () => {
    test('Renders all 6 Lecturer screens (/dashboard, /classes, /timetable, /students, /disputes, /settings)', async ({
      page,
      context,
      request,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await authenticateRole(request, context, 'lec_nguyen');

      const lecturerRoutes = [
        '/lecturer/dashboard',
        '/lecturer/classes',
        '/lecturer/timetable',
        '/lecturer/students',
        '/lecturer/disputes',
        '/lecturer/settings',
      ];

      for (const route of lecturerRoutes) {
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect(response?.status(), `HTTP status on ${route}`).toBeLessThan(400);
        await expect(page).toHaveURL(new RegExp(route.replace('/', '\\/')));

        await expect(page.locator('body')).not.toContainText(
          'Application error: a client-side exception has occurred',
        );
        const visibleElements = await page.locator('button, a').count();
        expect(visibleElements, `Interactive elements on ${route}`).toBeGreaterThan(2);
      }
    });
  });

  // ── 4. Role 3: Student Mobile UI (390x844 — iPhone 14 Pro) ─────────────────

  test.describe('4. Role: Student Mobile UI (390x844)', () => {
    test('Renders all 6 Student mobile screens (/dashboard, /face-register, /checkin/[id], /history, /disputes, /settings)', async ({
      page,
      context,
      request,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await authenticateRole(request, context, 'stu_2211001');

      const studentRoutes = [
        '/student/dashboard',
        '/student/face-register',
        '/student/checkin/0195f3a0-0000-7000-8000-000000000001',
        '/student/history',
        '/student/disputes',
        '/student/settings',
      ];

      for (const route of studentRoutes) {
        const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
        expect(response?.status(), `HTTP status on ${route}`).toBeLessThan(400);
        await expect(page).toHaveURL(new RegExp(route.split('/').slice(0, 3).join('\\/')));

        await expect(page.locator('body')).not.toContainText(
          'Application error: a client-side exception has occurred',
        );
        const uiElements = await page.locator('button, a, div').count();
        expect(uiElements, `Rendered DOM nodes on ${route}`).toBeGreaterThan(5);
      }
    });
  });
});
