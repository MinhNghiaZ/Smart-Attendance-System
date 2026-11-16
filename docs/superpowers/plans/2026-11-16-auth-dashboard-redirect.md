# Authenticated User Auto-Redirect to Role Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically redirect authenticated users accessing the root URL (`/`) or `/login` directly to their role-specific dashboard (`/admin/dashboard`, `/lecturer/dashboard`, `/student/dashboard`), preventing unwanted login screens and eliminating UI flicker.

**Architecture:** Next.js Edge Proxy (`src/proxy.ts`) inspects the `access_token` HttpOnly cookie and performs an instantaneous HTTP 307 redirect based on the decoded JWT role for `/` and `/login`. Next.js Server Component `src/app/page.tsx` provides server-side redundancy, while `src/app/login/page.tsx` integrates client-side fallback via `useCurrentUser()` to handle silent refresh when an access token has expired but the session remains valid.

**Tech Stack:** Next.js 16 (Turbopack, Proxy/Middleware, Server Components), TypeScript, `jwt-decode`, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-16-auth-dashboard-redirect-design.md`

## Global Constraints

- Never hardcode secrets, roles, or endpoints.
- Role types must strictly match `'admin' | 'lecturer' | 'student'`.
- All auth tokens live in `HttpOnly` cookies (`access_token`, `refresh_token`).
- Token inspection in proxy must verify expiration (`exp`) and safely handle malformed or unsigned payloads without throwing uncaught exceptions.
- Unit tests must be written with Vitest in `frontend/` before writing implementation code.
- Next.js production build (`npm --prefix frontend run build`) must pass cleanly.

## Review Focus

1. **Expired `access_token` with active `refresh_token`:** Proxy treats expired `access_token` as unauthenticated for `/login` so it doesn't cause a redirect loop; client-side `/login` executes silent refresh and then smoothly routes to the dashboard.
2. **Malformed or tampered JWT cookie:** `getRoleFromToken` gracefully catches parse errors and returns `null` rather than crashing the Edge runtime.
3. **Cross-role URL tampering:** A logged-in `student` accessing `/admin/*` or `/lecturer/*` is safely bounced back to `/student/dashboard` instead of being dropped at `/login`.
4. **Direct bookmark/link to `/login`:** A user with an active valid token who clicks or types `/login` is redirected immediately (HTTP 307) to their appropriate dashboard.
5. **Root path (`/`) without auth:** Unauthenticated users accessing `/` are redirected to `/login` without looping.

---

### Task 1: Auth Redirection Utilities (`auth-redirect.ts`)

**Files:**
- Create: `frontend/src/lib/utils/auth-redirect.ts`
- Test: `frontend/src/lib/utils/__tests__/auth-redirect.test.ts`

**Interfaces:**
- Consumes: `jwt-decode`
- Produces:
  - `type UserRole = 'admin' | 'lecturer' | 'student'`
  - `getRoleFromToken(token?: string | null): UserRole | null`
  - `getDashboardPath(role: UserRole): string`
  - `isValidUserRole(role: unknown): role is UserRole`

- [ ] **Step 1: Write the failing unit tests for auth redirect utilities**

Create `frontend/src/lib/utils/__tests__/auth-redirect.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { getRoleFromToken, getDashboardPath, isValidUserRole } from '../auth-redirect';

// Helper to create simple mock JWT
function createMockJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.mock_signature`;
}

describe('Auth Redirection Utilities (auth-redirect.ts)', () => {
  describe('isValidUserRole', () => {
    it('accepts valid roles', () => {
      expect(isValidUserRole('admin')).toBe(true);
      expect(isValidUserRole('lecturer')).toBe(true);
      expect(isValidUserRole('student')).toBe(true);
    });

    it('rejects invalid roles or non-string values', () => {
      expect(isValidUserRole('superadmin')).toBe(false);
      expect(isValidUserRole('')).toBe(false);
      expect(isValidUserRole(null)).toBe(false);
      expect(isValidUserRole(undefined)).toBe(false);
      expect(isValidUserRole(123)).toBe(false);
    });
  });

  describe('getDashboardPath', () => {
    it('maps each role to its correct dashboard path', () => {
      expect(getDashboardPath('admin')).toBe('/admin/dashboard');
      expect(getDashboardPath('lecturer')).toBe('/lecturer/dashboard');
      expect(getDashboardPath('student')).toBe('/student/dashboard');
    });
  });

  describe('getRoleFromToken', () => {
    it('extracts role from a valid, unexpired token', () => {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const adminToken = createMockJwt({ sub: 'user-1', role: 'admin', exp: futureExp });
      const lecturerToken = createMockJwt({ sub: 'user-2', role: 'lecturer', exp: futureExp });
      const studentToken = createMockJwt({ sub: 'user-3', role: 'student', exp: futureExp });

      expect(getRoleFromToken(adminToken)).toBe('admin');
      expect(getRoleFromToken(lecturerToken)).toBe('lecturer');
      expect(getRoleFromToken(studentToken)).toBe('student');
    });

    it('returns null if token is expired', () => {
      const pastExp = Math.floor(Date.now() / 1000) - 60;
      const expiredToken = createMockJwt({ sub: 'user-1', role: 'admin', exp: pastExp });
      expect(getRoleFromToken(expiredToken)).toBeNull();
    });

    it('returns null if role is missing or invalid', () => {
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const noRoleToken = createMockJwt({ sub: 'user-1', exp: futureExp });
      const badRoleToken = createMockJwt({ sub: 'user-1', role: 'guest', exp: futureExp });

      expect(getRoleFromToken(noRoleToken)).toBeNull();
      expect(getRoleFromToken(badRoleToken)).toBeNull();
    });

    it('returns null for empty, null, undefined, or malformed strings', () => {
      expect(getRoleFromToken(null)).toBeNull();
      expect(getRoleFromToken(undefined)).toBeNull();
      expect(getRoleFromToken('')).toBeNull();
      expect(getRoleFromToken('not-a-token')).toBeNull();
      expect(getRoleFromToken('a.b')).toBeNull();
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/utils/__tests__/auth-redirect.test.ts` (from `frontend/`)  
Expected: FAIL with "Cannot find module '../auth-redirect'"

- [ ] **Step 3: Implement `auth-redirect.ts`**

Create `frontend/src/lib/utils/auth-redirect.ts`:
```typescript
import { jwtDecode } from 'jwt-decode';

export type UserRole = 'admin' | 'lecturer' | 'student';

export interface DecodedAuthToken {
  sub?: string;
  role?: string;
  exp?: number;
  iat?: number;
  jti?: string;
}

const VALID_ROLES = new Set<string>(['admin', 'lecturer', 'student']);

export function isValidUserRole(role: unknown): role is UserRole {
  return typeof role === 'string' && VALID_ROLES.has(role);
}

export function getDashboardPath(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin/dashboard';
    case 'lecturer':
      return '/lecturer/dashboard';
    case 'student':
      return '/student/dashboard';
  }
}

export function getRoleFromToken(token?: string | null): UserRole | null {
  if (!token || typeof token !== 'string') {
    return null;
  }

  try {
    const payload = jwtDecode<DecodedAuthToken>(token);

    if (payload.exp && Date.now() >= payload.exp * 1000) {
      return null;
    }

    if (isValidUserRole(payload.role)) {
      return payload.role;
    }

    return null;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/utils/__tests__/auth-redirect.test.ts` (from `frontend/`)  
Expected: PASS (all tests green)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/utils/auth-redirect.ts frontend/src/lib/utils/__tests__/auth-redirect.test.ts
git commit -m "feat(auth): add auth redirection utilities and tests"
```

---

### Task 2: Next.js Proxy Auth Guard & Redirection (`frontend/src/proxy.ts`)

**Files:**
- Modify: `frontend/src/proxy.ts`
- Create: `frontend/src/__tests__/proxy.test.ts`

**Interfaces:**
- Consumes: `getRoleFromToken`, `getDashboardPath`, `UserRole` from `@/lib/utils/auth-redirect`
- Updates: Next.js Proxy/Middleware handler for `/`, `/login`, and protected route guards.

- [ ] **Step 1: Write unit tests for proxy routing logic**

Create `frontend/src/__tests__/proxy.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '../proxy';

function createMockJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.mock_sig`;
}

function makeRequest(pathname: string, cookies: Record<string, string> = {}): NextRequest {
  const url = `https://sas.eiu.com.vn${pathname}`;
  const req = new NextRequest(url);
  Object.entries(cookies).forEach(([k, v]) => {
    req.cookies.set(k, v);
  });
  return req;
}

describe('Next.js Proxy / Middleware (proxy.ts)', () => {
  const validAdminToken = createMockJwt({
    role: 'admin',
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  const validStudentToken = createMockJwt({
    role: 'student',
    exp: Math.floor(Date.now() / 1000) + 3600,
  });

  describe('Root path (/)', () => {
    it('redirects unauthenticated visitor to /login', () => {
      const req = makeRequest('/');
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('https://sas.eiu.com.vn/login');
    });

    it('redirects authenticated admin to /admin/dashboard', () => {
      const req = makeRequest('/', { access_token: validAdminToken });
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('https://sas.eiu.com.vn/admin/dashboard');
    });

    it('redirects authenticated student to /student/dashboard', () => {
      const req = makeRequest('/', { access_token: validStudentToken });
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('https://sas.eiu.com.vn/student/dashboard');
    });
  });

  describe('Login path (/login)', () => {
    it('allows unauthenticated visitor to view login page', () => {
      const req = makeRequest('/login');
      const res = proxy(req);
      // NextResponse.next() leaves status 200 and no redirect location
      expect(res.headers.get('location')).toBeNull();
    });

    it('redirects authenticated admin to /admin/dashboard', () => {
      const req = makeRequest('/login', { access_token: validAdminToken });
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('https://sas.eiu.com.vn/admin/dashboard');
    });

    it('redirects authenticated student to /student/dashboard', () => {
      const req = makeRequest('/login', { access_token: validStudentToken });
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('https://sas.eiu.com.vn/student/dashboard');
    });
  });

  describe('Protected routes (/admin, /lecturer, /student)', () => {
    it('redirects unauthenticated user to /login?redirect=...', () => {
      const req = makeRequest('/admin/classes');
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('https://sas.eiu.com.vn/login?redirect=%2Fadmin%2Fclasses');
    });

    it('redirects student attempting to access /admin/classes to /student/dashboard', () => {
      const req = makeRequest('/admin/classes', { access_token: validStudentToken });
      const res = proxy(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('https://sas.eiu.com.vn/student/dashboard');
    });

    it('allows student to access /student/dashboard', () => {
      const req = makeRequest('/student/dashboard', { access_token: validStudentToken });
      const res = proxy(req);
      expect(res.headers.get('location')).toBeNull();
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/proxy.test.ts` (from `frontend/`)  
Expected: FAIL because `/` and `/login` currently return `NextResponse.next()` without redirecting authenticated users.

- [ ] **Step 3: Update `frontend/src/proxy.ts`**

Update `frontend/src/proxy.ts`:
```typescript
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getRoleFromToken, getDashboardPath } from './lib/utils/auth-redirect';

/**
 * Next.js Proxy / Middleware — Smart Auth & Role Guard
 *
 * 1. Root route (/):
 *    - Nếu đã đăng nhập: chuyển hướng 307 sang dashboard của role.
 *    - Nếu chưa đăng nhập: chuyển hướng 307 về /login.
 * 2. Login route (/login):
 *    - Nếu đã đăng nhập: chuyển hướng 307 sang dashboard của role.
 *    - Nếu chưa đăng nhập: cho phép truy cập.
 * 3. Protected routes (/admin, /lecturer, /student):
 *    - Thiếu cả 2 token: chuyển hướng về /login?redirect=...
 *    - Đã đăng nhập nhưng truy cập route của role khác: chuyển hướng về đúng dashboard của mình.
 *    - Hợp lệ: cho phép truy cập.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const accessToken = request.cookies.get('access_token')?.value;
  const role = getRoleFromToken(accessToken);

  // 1. Xử lý trang chủ (/)
  if (pathname === '/') {
    if (role) {
      return NextResponse.redirect(new URL(getDashboardPath(role), request.url));
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // 2. Xử lý trang đăng nhập (/login)
  if (pathname === '/login') {
    if (role) {
      return NextResponse.redirect(new URL(getDashboardPath(role), request.url));
    }
    return NextResponse.next();
  }

  // 3. Xử lý các route được bảo vệ
  const protectedPrefixes = ['/admin', '/lecturer', '/student'];
  const matchedPrefix = protectedPrefixes.find((prefix) => pathname.startsWith(prefix));

  if (!matchedPrefix) {
    return NextResponse.next();
  }

  const hasAccessToken = request.cookies.has('access_token');
  const hasRefreshToken = request.cookies.has('refresh_token');

  // Chưa đăng nhập (không có token nào)
  if (!hasAccessToken && !hasRefreshToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Đã có role hợp lệ: kiểm tra xem role có khớp với prefix route không
  if (role) {
    const expectedPrefix = `/${role}`;
    if (!pathname.startsWith(expectedPrefix)) {
      return NextResponse.redirect(new URL(getDashboardPath(role), request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/login',
    '/admin/:path*',
    '/lecturer/:path*',
    '/student/:path*',
  ],
};

export { proxy as middleware };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/__tests__/proxy.test.ts` (from `frontend/`)  
Expected: PASS (all tests green)

- [ ] **Step 5: Commit**

```bash
git add frontend/src/proxy.ts frontend/src/__tests__/proxy.test.ts
git commit -m "feat(proxy): route authenticated users to role dashboards from root and login"
```

---

### Task 3: Root Page (`page.tsx`) & Login Page (`login/page.tsx`) Redundancy

**Files:**
- Modify: `frontend/src/app/page.tsx`
- Modify: `frontend/src/app/login/page.tsx`

**Interfaces:**
- Consumes: `cookies` from `next/headers`, `getRoleFromToken`, `getDashboardPath`
- Consumes: `useCurrentUser` in `login/page.tsx`

- [ ] **Step 1: Update Server Component `frontend/src/app/page.tsx`**

In `frontend/src/app/page.tsx`:
```tsx
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getRoleFromToken, getDashboardPath } from '@/lib/utils/auth-redirect';

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get('access_token')?.value;
  const role = getRoleFromToken(token);

  if (role) {
    redirect(getDashboardPath(role));
  }

  redirect('/login');
}
```

- [ ] **Step 2: Add client-side redirect fallback in `frontend/src/app/login/page.tsx`**

In `frontend/src/app/login/page.tsx`:
Add `useCurrentUser` check inside `LoginForm`:
```tsx
  const { data: currentUser } = useCurrentUser();

  // Tự động chuyển tiếp nếu người dùng đã có phiên đăng nhập hợp lệ (ví dụ: sau khi silent refresh thành công)
  useEffect(() => {
    if (currentUser?.role) {
      const role =
        typeof currentUser.role === 'string'
          ? currentUser.role
          : (currentUser.role as any)?.roleName;

      if (role === 'admin') {
        router.replace('/admin/dashboard');
      } else if (role === 'lecturer') {
        router.replace('/lecturer/dashboard');
      } else if (role === 'student') {
        router.replace('/student/dashboard');
      }
    }
  }, [currentUser, router]);
```

- [ ] **Step 3: Run existing and new test suites**

Run: `npx vitest run src/__tests__/proxy.test.ts src/lib/utils/__tests__/auth-redirect.test.ts` (from `frontend/`)  
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/page.tsx frontend/src/app/login/page.tsx
git commit -m "feat(auth): add server and client level dashboard redirection fallbacks"
```

---

### Task 4: Full Build & Integration Verification

**Files:**
- Run full verification commands across `frontend/`.

- [ ] **Step 1: Run complete unit test suite**

Run: `npx vitest run src/__tests__/proxy.test.ts src/lib/utils/__tests__/auth-redirect.test.ts` (from `frontend/`)  
Expected: PASS

- [ ] **Step 2: Run Next.js production build**

Run: `npm --prefix frontend run build`  
Expected: Build passes with exit code 0. `ƒ Proxy (Middleware)` registers `/`, `/login`, `/admin/:path*`, `/lecturer/:path*`, `/student/:path*`.

- [ ] **Step 3: Commit any remaining touches**

```bash
git status
```
Ensure working tree is clean.
