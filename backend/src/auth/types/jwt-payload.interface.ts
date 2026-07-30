/**
 * JwtPayload — the single source of truth for the Access Token payload shape.
 * Every other file that reads JWT payload data must import from this interface.
 *
 * Fields:
 *  sub   — user UUID (maps to user.userId in Prisma)
 *  role  — role name string ('admin' | 'lecturer' | 'student')
 *  jti   — JWT ID: unique identifier for this token instance, used for blacklisting
 *  iat   — issued-at Unix timestamp (added by @nestjs/jwt automatically)
 *  exp   — expiry Unix timestamp (added by @nestjs/jwt automatically)
 */
export interface JwtPayload {
  sub: string;
  role: 'admin' | 'lecturer' | 'student';
  jti: string;
  iat: number;
  exp: number;
}
