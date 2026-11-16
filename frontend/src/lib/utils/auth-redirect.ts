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
