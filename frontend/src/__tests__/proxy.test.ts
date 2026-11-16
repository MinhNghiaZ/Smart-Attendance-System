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
