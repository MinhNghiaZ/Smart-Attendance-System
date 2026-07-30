import { SetMetadata } from '@nestjs/common';

/**
 * Metadata key used by RolesGuard to read the required roles for a route.
 * Must be kept in sync with any Reflector.getAllAndOverride() calls.
 */
export const ROLES_KEY = 'roles';

/**
 * @Roles(...roles) — declares which roles are permitted to access a route.
 *
 * Evaluated by RolesGuard after JwtAuthGuard has validated the token.
 * If a user's role is not in the permitted list, RolesGuard throws ForbiddenException.
 *
 * Can be applied at both the method level and the class level.
 *
 * @example
 * @Roles('admin', 'lecturer')
 * @Patch(':id')
 * update() { ... }
 */
export const Roles = (...roles: Array<'admin' | 'lecturer' | 'student'>) =>
  SetMetadata(ROLES_KEY, roles);
