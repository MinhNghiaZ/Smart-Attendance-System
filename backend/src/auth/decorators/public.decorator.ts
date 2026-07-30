import { SetMetadata } from '@nestjs/common';

/**
 * Metadata key used by JwtAuthGuard to identify public routes.
 * Must be kept in sync with any Reflector.getAllAndOverride() calls.
 */
export const IS_PUBLIC_KEY = 'isPublic';

/**
 * @Public() — marks a route handler or controller as publicly accessible.
 *
 * Routes decorated with @Public() bypass JwtAuthGuard token validation entirely.
 * Services on public routes must NOT assume req.user is populated.
 *
 * Can be applied at both the method level and the class level.
 *
 * @example
 * @Public()
 * @Post('login')
 * login() { ... }
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
