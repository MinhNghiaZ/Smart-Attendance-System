/**
 * Jest setupFiles for E2E tests.
 * Runs in each test worker process BEFORE any modules are imported.
 * This ensures NestJS decorators and ConfigModule read test-specific values.
 */
import 'dotenv/config';

// Raise throttle limits so sequential logins in E2E tests don't hit the
// 5/60s login rate limit. Production limits are unaffected.
process.env.THROTTLE_LIMIT = '1000';
process.env.THROTTLE_LOGIN_LIMIT = '1000';

process.env.ENABLE_2FA = 'false';
