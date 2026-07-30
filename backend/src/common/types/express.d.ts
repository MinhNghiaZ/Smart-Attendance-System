import type { JwtPayload } from '../../auth/types/jwt-payload.interface';

/**
 * Express Request type augmentation.
 *
 * Adds the `user` property that JwtAuthGuard (Phase 3) attaches to the
 * request object after successful token validation.
 *
 * Services and controllers on protected routes can read req.user safely.
 * Services on @Public() routes must NOT read req.user — it will be undefined.
 */
declare global {
  namespace Express {
    interface Request {
      user?: Pick<JwtPayload, 'sub' | 'role' | 'jti' | 'exp'>;
    }
  }
}
