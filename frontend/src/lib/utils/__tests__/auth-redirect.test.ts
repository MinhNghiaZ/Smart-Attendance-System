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
