# Phase 3 — Authentication & RBAC Implementation Plan
## Smart Attendance System

> [!IMPORTANT]
> This plan is derived exclusively from the verified conclusions of the Architecture Review and Independent Verification Report. No previously verified decision is re-evaluated here. Where an earlier claim was corrected, this plan uses the corrected version.

---

## Architectural Baseline (From Verified Reviews)

The following decisions are final and must not be revisited during implementation:

| Decision | Verified Conclusion |
|---|---|
| Token storage | `HttpOnly` cookies — both Access Token and Refresh Token |
| Cookie flags | `httpOnly: true`, `secure: NODE_ENV === 'production'`, `sameSite: 'strict'` |
| Access Token lifetime | 15 minutes |
| Refresh Token lifetime | 7 days |
| JWT signing secrets | Separate secrets for AT and RT |
| JWT payload fields | `sub` (userId), `role` (roleName), `jti` (crypto.randomUUID()), `iat`, `exp` |
| `jti` generation | `crypto.randomUUID()` — Node.js built-in, no extra dependency |
| JWT library | `@nestjs/jwt` only — no Passport, no `passport-jwt` |
| Blacklist key | `blacklist:<jti>` — stores `"1"`, TTL = remaining token lifetime |
| Refresh token store | `rt_fingerprint:<userId>` — stores SHA-256 hash of RT, TTL = 7 days |
| Blacklist check order | After signature verification, before attaching `req.user` |
| RBAC layer | Global `APP_GUARD` — `JwtAuthGuard` declared before `RolesGuard` |
| Ownership layer | Service layer only — never inside guards |
| Route audit | E2E test using `DiscoveryService.getControllers()` + `MetadataScanner.getAllMethodNames()` |
| `@Public()` on Swagger | Not possible — use path-check in guard or dev-only Express middleware |
| WS gateway guards | Future concern; requires `context.getType()` branch in guard + `handleConnection()` for handshake |
| CORS origin | `ALLOWED_ORIGIN` env variable, validated at startup |
| Redis password | `REDIS_PASSWORD` env variable — required in production |
| Brute-force protection | `@nestjs/throttler` on `/auth/login` |
| Role strings | Exact lowercase: `'admin'`, `'lecturer'`, `'student'` (matches DB seed) |

---

## RBAC Permission Matrix

> Defines which roles may call each endpoint category. Ownership rules (documented separately) further restrict what a role can do within that endpoint.

| Endpoint Category | admin | lecturer | student | Guard |
|---|---|---|---|---|
| `POST /auth/login` | `@Public()` | `@Public()` | `@Public()` | none |
| `POST /auth/logout` | ✅ | ✅ | ✅ | `@Roles('admin','lecturer','student')` |
| `POST /auth/refresh` | `@Public()` | `@Public()` | `@Public()` | none — RT cookie is the credential; AT may be expired |
| `GET /users` | ✅ | — | — | `@Roles('admin')` |
| `GET /users/:id` | ✅ | ✅ (own) | ✅ (own) | `@Roles('admin','lecturer','student')` |
| `POST /users` | ✅ | — | — | `@Roles('admin')` |
| `PATCH /users/:id` | ✅ | — | — | `@Roles('admin')` |
| `GET /class-sections` | ✅ | ✅ | ✅ | `@Roles('admin','lecturer','student')` |
| `POST /class-sections` | ✅ | ✅ | — | `@Roles('admin','lecturer')` |
| `PATCH /class-sections/:id` | ✅ | ✅ (owned) | — | `@Roles('admin','lecturer')` |
| `DELETE /class-sections/:id` | ✅ | — | — | `@Roles('admin')` |
| `POST /sessions/start` | ✅ | ✅ (owned) | — | `@Roles('admin','lecturer')` |
| `POST /sessions/end` | ✅ | ✅ (owned) | — | `@Roles('admin','lecturer')` |
| `GET /attendance` | ✅ | ✅ (own sections) | ✅ (own) | `@Roles('admin','lecturer','student')` |
| `PATCH /attendance/:id` | ✅ | ✅ (own section) | — | `@Roles('admin','lecturer')` |
| `POST /disputes` | ✅ | — | ✅ | `@Roles('admin','student')` |
| `PATCH /disputes/:id` | ✅ | ✅ (own section) | — | `@Roles('admin','lecturer')` |
| `GET /enrollments` | ✅ | ✅ | ✅ (own) | `@Roles('admin','lecturer','student')` |
| `GET /system-config` | ✅ | — | — | `@Roles('admin')` |
| `PATCH /system-config/:id` | ✅ | — | — | `@Roles('admin')` |

> **Note:** The parenthetical labels (e.g., "own", "owned") are **not** enforced by the guard. They are ownership constraints enforced in the service layer. The guard only checks whether the role is in the permitted list.

---

## Ownership Rules (Service Layer)

All 7 ownership rules. Each must be enforced in the relevant service, never in a guard.

| Rule | Who | What | Join chain | Service method |
|---|---|---|---|---|
| R1 | Lecturer | May only mutate `ClassSection` records they own | `class_section.lecturer_id === req.user.sub` | `ClassSectionService` |
| R2 | Lecturer | May only resolve `AttendanceDispute` for their sections | `dispute → attendance → enrollment → class_section.lecturer_id === req.user.sub` | `DisputeService` |
| R3 | Student | May only read their own `Attendance` records | `attendance → enrollment.student_id === req.user.sub` | `AttendanceService` |
| R4 | Admin | Unrestricted — short-circuit all ownership checks | `if (user.role === 'admin') return` | All services |
| R5 | Student | May not access an `Enrollment` by ID unless they own it | `enrollment.student_id === req.user.sub` | `EnrollmentService` |
| R6 | Lecturer | May not start/end/cancel a `ClassSession` unless they own the parent section | `session → schedule → class_section.lecturer_id === req.user.sub` (3-join chain) | `SessionService` |
| R7 | Lecturer | May only **read** `Attendance` records for sections they own | `attendance → enrollment → class_section.lecturer_id === req.user.sub` | `AttendanceService` |

> **R6 join chain (verified from schema.prisma):**
> `class_session.schedule_id → section_schedule.schedule_id`
> `section_schedule.section_id → class_section.section_id`
> `class_section.lecturer_id → user.user_id`

> **R7 join chain:** `attendance.enrollment_id → enrollment.section_id → class_section.lecturer_id === req.user.sub`

> **Bonus (from verification report):** Room changes on `SectionSchedule` also require R1-style ownership verification. Plan this for when the room-change endpoint is implemented.

---

## Redis Key Schema

| Key pattern | Value | TTL | Purpose |
|---|---|---|---|
| `blacklist:<jti>` | `"1"` | Remaining AT lifetime (`exp - now` in seconds) | Access token revocation on logout |
| `rt_fingerprint:<userId>` | SHA-256 hex digest of Refresh Token string | 7 days | Server-side Refresh Token tracking |

---

## JWT Payload Contract

```
JwtPayload {
  sub:  string    // userId (UUID from user table)
  role: string    // 'admin' | 'lecturer' | 'student'
  jti:  string    // crypto.randomUUID() — unique per token issuance
  iat:  number    // issued-at (Unix timestamp, set by @nestjs/jwt)
  exp:  number    // expiry (Unix timestamp, set by @nestjs/jwt)
}
```

This payload intentionally omits: `email`, `fullName`, `username`, `avatarUrl` — no PII in the token.

---

## Full File Manifest

### New files to create

```
src/auth/
  auth.module.ts
  auth.controller.ts
  auth.service.ts
  decorators/
    public.decorator.ts
    roles.decorator.ts
  dto/
    login.dto.ts
  guards/
    jwt-auth.guard.ts
    roles.guard.ts
  types/
    jwt-payload.interface.ts

src/redis/
  redis.module.ts
  redis.service.ts

test/
  auth.e2e-spec.ts          ← auth flow E2E tests
  route-audit.e2e-spec.ts   ← route decorator coverage test
```

### Files to modify

```
src/app.module.ts           ← import AuthModule, RedisModule; register APP_GUARDs
src/main.ts                 ← CORS env variable; throttler middleware
src/config/configuration.ts ← add jwtSecret, jwtRefreshSecret, allowedOrigin, redis config
src/config/env.validation.ts ← add JWT_SECRET, JWT_REFRESH_SECRET, ALLOWED_ORIGIN, REDIS_PASSWORD
docker/docker-compose.yml   ← add requirepass command to Redis service; remove exposed port
.env                        ← add JWT_SECRET, JWT_REFRESH_SECRET, ALLOWED_ORIGIN, REDIS_PASSWORD
.env.example                ← add all new variables as documented placeholders
package.json                ← add @nestjs/jwt, @nestjs/throttler, ioredis (or @nestjs/cache-manager)
```

---

## Phase 1 — Infrastructure & Environment

### Goal
Establish all environment variables, configuration, Redis connection, and package dependencies required by every subsequent phase. Nothing in phases 2–7 can be implemented without these foundations.

### Prerequisites
- Docker Compose stack running (postgres + redis containers exist).
- `src/config/configuration.ts` and `src/config/env.validation.ts` already exist.
- `.env` and `.env.example` already exist.

### Tasks

**T1.1 — Add new environment variables to `.env`**
Add the following keys with local development values:
- `JWT_SECRET` — a long random string (≥ 64 hex characters), separate from RT secret
- `JWT_REFRESH_SECRET` — a different long random string (≥ 64 hex characters)
- `JWT_ACCESS_EXPIRES_IN` — `'15m'`
- `JWT_REFRESH_EXPIRES_IN` — `'7d'`
- `REDIS_PASSWORD` — a development password (e.g., `dev_redis_password`)
- `ALLOWED_ORIGIN` — `http://localhost:3000`

**T1.2 — Update `.env.example`**
Add placeholder entries for all 6 new variables. Each placeholder must describe its purpose but must not contain real values.

**T1.3 — Update `configuration.ts`**
Extend the exported configuration object to include:
- `jwt.secret` → `process.env.JWT_SECRET`
- `jwt.refreshSecret` → `process.env.JWT_REFRESH_SECRET`
- `jwt.accessExpiresIn` → `process.env.JWT_ACCESS_EXPIRES_IN`
- `jwt.refreshExpiresIn` → `process.env.JWT_REFRESH_EXPIRES_IN`
- `redis.host` → `process.env.REDIS_HOST`
- `redis.port` → `parseInt(process.env.REDIS_PORT, 10)`
- `redis.password` → `process.env.REDIS_PASSWORD`
- `cors.allowedOrigin` → `process.env.ALLOWED_ORIGIN`

**T1.4 — Update `env.validation.ts`**
Add validated fields for:
- `JWT_SECRET: @IsString() @MinLength(32)`
- `JWT_REFRESH_SECRET: @IsString() @MinLength(32)`
- `JWT_ACCESS_EXPIRES_IN: @IsString()`
- `JWT_REFRESH_EXPIRES_IN: @IsString()`
- `REDIS_PASSWORD: @IsString() @IsOptional()` — optional so dev without password doesn't break
- `ALLOWED_ORIGIN: @IsString()`
- `REDIS_HOST: @IsString()`
- `REDIS_PORT: @IsNumber() @Min(1) @Max(65535)`

**T1.5 — Update `docker-compose.yml`**
Modify the Redis service:
- Add `command: /bin/sh -c "redis-server --requirepass $$REDIS_PASSWORD"`
- Add `environment: - REDIS_PASSWORD=${REDIS_PASSWORD}`
- Keep port `6379:6379` exposed for local development (document that production must remove this)

**T1.6 — Install new packages**
Add to `dependencies` in `package.json`:
- `@nestjs/jwt` — JWT signing and verification
- `@nestjs/throttler` — rate limiting for login endpoint
- `ioredis` — Redis client with full TypeScript support and better connection handling than the default node-redis

Add to `devDependencies`:
- `@types/ioredis` — if not bundled with ioredis v5+

**T1.7 — Create `src/redis/redis.module.ts` and `src/redis/redis.service.ts`**
- `RedisModule` is a global module (`@Global()`) that provides a configured `ioredis` client.
- `RedisService` wraps the ioredis client and exposes typed methods: `set(key, value, ttlSeconds)`, `get(key)`, `del(key)`, `exists(key)`.
- The service must handle Redis connection errors gracefully: log the error, do not crash the application. If Redis is unavailable during a blacklist check, fail closed (return 401, log `REDIS_UNAVAILABLE`).
- Connection parameters come from `ConfigService`, not hardcoded.

### Files

**Create:**
- `src/redis/redis.module.ts`
- `src/redis/redis.service.ts`

**Modify:**
- `src/config/configuration.ts`
- `src/config/env.validation.ts`
- `docker/docker-compose.yml`
- `.env`
- `.env.example`
- `package.json`

### Deliverables
- All 6 new environment variables defined and validated at startup.
- `RedisService` injectable and functional.
- Application starts cleanly with the new env variables present.
- Application fails at startup with a descriptive error if `JWT_SECRET` or `JWT_REFRESH_SECRET` is missing.

### Verification Checklist

**Functional:**
- [ ] `npx tsc --noEmit --skipLibCheck` passes with zero errors after package install.
- [ ] Application starts with all new env variables present.
- [ ] Application fails startup with a clear error if `JWT_SECRET` is absent.
- [ ] `RedisService.set('test', '1', 10)` and `RedisService.get('test')` return expected values.
- [ ] Redis container responds to `redis-cli -a <REDIS_PASSWORD> PING`.

**Security:**
- [ ] `.env` is listed in `.gitignore` (already confirmed, verify not accidentally removed).
- [ ] `.env.example` contains no real secret values.
- [ ] `JWT_SECRET` and `JWT_REFRESH_SECRET` are different strings.

**Edge cases:**
- [ ] Application logs a structured error (does not crash) if Redis is unreachable.
- [ ] `REDIS_PASSWORD` omitted from env → `REDIS_PASSWORD` is optional in validator, Redis client connects without auth (dev scenario).

### Risks

| Risk | Mitigation |
|---|---|
| `ioredis` and `@nestjs/cache-manager` conflict | Do not install cache-manager unless explicitly needed. Use ioredis directly via `RedisService`. |
| Redis password set in docker-compose but not in `.env` | The Redis service will refuse connections. Add password to both. |
| `configuration.ts` `parseInt` on REDIS_PORT fails if value is empty | Use `parseInt(process.env.REDIS_PORT ?? '6379', 10)` with a default. |

### Completion Criteria
- `npm run start:dev` starts without errors.
- All 6 new env vars are validated by the schema.
- `RedisService` is injectable and passes a basic connectivity check.
- `npx tsc --noEmit` passes.

---

## Phase 2 — AuthModule Skeleton, Decorators & Types

### Goal
Create the full structural scaffold of the `AuthModule` — all files, classes, and types — with no business logic yet. This phase establishes the decorator contracts and type definitions that every subsequent phase depends on.

### Prerequisites
- Phase 1 complete.
- `RedisModule` and `RedisService` are injectable.
- `@nestjs/jwt` is installed.

### Tasks

**T2.1 — Create `src/auth/types/jwt-payload.interface.ts`**
Define the `JwtPayload` interface with fields: `sub`, `role`, `jti`, `iat`, `exp`. This interface is the single source of truth for the token payload shape. No other file should redeclare it.

**T2.2 — Create `src/auth/decorators/public.decorator.ts`**
- Export constant `IS_PUBLIC_KEY = 'isPublic'`.
- Export decorator `Public` using `SetMetadata(IS_PUBLIC_KEY, true)`.
- The decorator must be applicable at both class and method level.

**T2.3 — Create `src/auth/decorators/roles.decorator.ts`**
- Export constant `ROLES_KEY = 'roles'`.
- Export decorator `Roles(...roles: string[])` using `SetMetadata(ROLES_KEY, roles)`.
- Type the `roles` parameter as `Array<'admin' | 'lecturer' | 'student'>`.

**T2.4 — Create `src/auth/dto/login.dto.ts`**
Define a `LoginDto` class with:
- `username: string` — `@IsString()`, `@IsNotEmpty()`, `@MaxLength(255)`
- `password: string` — `@IsString()`, `@IsNotEmpty()`, `@MaxLength(128)`
No email field. Authentication is by username/password per the seeded schema.

**T2.5 — Create `src/auth/auth.service.ts`**
Skeleton only — inject `JwtService`, `RedisService`, `PrismaService`. Define method signatures with `NotImplementedException` bodies:
- `login(dto: LoginDto, res: Response): Promise<void>`
- `logout(jti: string, exp: number, userId: string, res: Response): Promise<void>`
- `refresh(refreshToken: string, res: Response): Promise<void>`

**T2.6 — Create `src/auth/auth.controller.ts`**
Skeleton only — define three route handlers:
- `POST /auth/login` — decorated `@Public()`, delegates to `AuthService.login()`
- `POST /auth/logout` — decorated `@Roles('admin','lecturer','student')`, delegates to `AuthService.logout()`
- `POST /auth/refresh` — decorated `@Public()` (the guard cannot check an expired AT; the RT cookie is the credential), delegates to `AuthService.refresh()`

**T2.7 — Create `src/auth/guards/jwt-auth.guard.ts`**
Skeleton only — implements `CanActivate`, injects `JwtService`, `RedisService`, `ConfigService`, `Reflector`. `canActivate` returns `true` unconditionally for now.

**T2.8 — Create `src/auth/guards/roles.guard.ts`**
Skeleton only — implements `CanActivate`, injects `Reflector`. `canActivate` returns `true` unconditionally for now.

**T2.9 — Create `src/auth/auth.module.ts`**
- Imports: `JwtModule.registerAsync()` (reads secret from `ConfigService`), `RedisModule`, `DatabaseModule`.
- Providers: `AuthService`, `JwtAuthGuard`, `RolesGuard`.
- Controllers: `AuthController`.
- Exports: `JwtAuthGuard`, `JwtModule` (for future gateway use).

**T2.10 — Register `AuthModule` in `AppModule`**
Add `AuthModule` to `AppModule.imports`. Do not register global guards yet — that happens in Phase 3.

### Files

**Create:**
- `src/auth/auth.module.ts`
- `src/auth/auth.controller.ts`
- `src/auth/auth.service.ts`
- `src/auth/decorators/public.decorator.ts`
- `src/auth/decorators/roles.decorator.ts`
- `src/auth/dto/login.dto.ts`
- `src/auth/guards/jwt-auth.guard.ts`
- `src/auth/guards/roles.guard.ts`
- `src/auth/types/jwt-payload.interface.ts`

**Modify:**
- `src/app.module.ts` — import `AuthModule`

### Deliverables
- All auth module files exist with correct class structures and method signatures.
- `AuthModule` is imported into `AppModule`.
- Application compiles and starts without errors.
- No routes are protected yet (guards return `true`).

### Verification Checklist

**Functional:**
- [ ] `npx tsc --noEmit` passes.
- [ ] `npm run start:dev` starts without errors.
- [ ] `POST /auth/login` returns 404 or empty body (skeleton — expected).
- [ ] `@Public()` decorator applies metadata `IS_PUBLIC_KEY = true` on the handler (verify with `Reflect.getMetadata`).
- [ ] `@Roles('admin')` applies metadata `ROLES_KEY = ['admin']` on the handler.

**Edge cases:**
- [ ] `LoginDto` with empty `username` is rejected by `CustomValidationPipe` with 400.
- [ ] `LoginDto` with `username` over 255 chars is rejected with 400.

### Risks

| Risk | Mitigation |
|---|---|
| `JwtModule.registerAsync` missing `global: true` causes injection errors in guards | Set `global: true` in `JwtModule.registerAsync` options |
| `PrismaService` not available inside `AuthModule` | Import `DatabaseModule` inside `AuthModule` |
| Circular dependency between `AuthModule` and future modules | Keep `AuthModule` self-contained; other modules depend on it, not the reverse |

### Completion Criteria
- `npx tsc --noEmit` passes.
- All 9 new files exist with correct class structures.
- Application starts and the 3 auth routes are reachable (even if they return empty responses).

---

## Phase 3 — JwtAuthGuard, RolesGuard & Global Registration

### Goal
Implement the two guards with full logic and register them globally. After this phase, every HTTP route in the application is protected by default. All existing routes in `AppController` must be decorated before this phase is enabled.

### Prerequisites
- Phase 2 complete.
- `AppController` has an existing route (`GET /`). It must receive a decorator before global guards are enabled.

### Tasks

**T3.1 — Decorate existing `AppController` routes**
Before enabling global guards, every existing route handler in `AppController` (currently `GET /`) must receive either `@Public()` or `@Roles(...)`. Add `@Public()` to the health-check route.

**T3.2 — Implement `JwtAuthGuard.canActivate()`**
The implementation must follow this exact sequence:

1. **Context type check**: Read the execution context type.
   - If `context.getType() === 'ws'`, return `true`.
     > **TODO (SECURITY):** This is a deliberate placeholder for future WebSocket gateway support. Currently the project has no WebSocket gateways, so this branch is never reached in production. When WebSocket gateways are added, this `return true` **must** be replaced with real per-message authentication (e.g., validating a token passed in the WS message payload) and connection-level authentication must be added to the gateway's `handleConnection()` hook. Leaving `return true` in place once real gateways exist would be a fail-open security defect.
   - If `context.getType()` is any value other than `'http'` or `'ws'` (e.g., `'rpc'` or any future custom transport), throw `UnauthorizedException('Unsupported execution context')` — fail closed for unknown contexts. Do **not** use `!== 'http'` as a single branch; this would silently pass all unknown contexts.
2. **Public route check**: Use `this.reflector.getAllAndOverride(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])`. If `true`, return `true` immediately.
3. **Cookie extraction**: Extract the `access_token` cookie from `context.switchToHttp().getRequest()`. If absent, throw `UnauthorizedException('No token provided')`.
4. **JWT verification**: Call `this.jwtService.verifyAsync<JwtPayload>(token, { secret: this.configService.get('jwt.secret') })`. If it throws (expired, tampered, wrong secret), throw `UnauthorizedException('Invalid or expired token')`.
5. **Blacklist check**: Call `this.redisService.exists('blacklist:' + payload.jti)`. If the key exists, throw `UnauthorizedException('Token has been revoked')`.
6. **Attach user**: Set `request.user = { sub: payload.sub, role: payload.role, jti: payload.jti, exp: payload.exp }`.
7. Return `true`.

**T3.3 — Extend `Request` type**
Create or update a type declaration file to extend Express `Request` with a `user` property typed as `Pick<JwtPayload, 'sub' | 'role' | 'jti' | 'exp'>`. This prevents TypeScript errors when reading `req.user` in services.

**T3.4 — Implement `RolesGuard.canActivate()`**
The implementation:

1. Read roles metadata: `const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [context.getHandler(), context.getClass()])`.
2. If `requiredRoles` is empty or undefined, return `true`. (Routes with only `@Public()` will already have returned early in `JwtAuthGuard`. Routes with neither decorator will be caught by the route audit test.)
3. Extract `req.user` from the HTTP context. If absent (should not happen since `JwtAuthGuard` ran first), throw `UnauthorizedException`.
4. If `req.user.role` is in `requiredRoles`, return `true`. Otherwise throw `ForbiddenException('Insufficient role')`.

**T3.5 — Register guards globally in `AppModule`**
Add to `AppModule.providers`:
```
{ provide: APP_GUARD, useClass: JwtAuthGuard },
{ provide: APP_GUARD, useClass: RolesGuard },
```
`JwtAuthGuard` must be declared first — NestJS executes `APP_GUARD` providers in declaration order.

**T3.6 — Verify fail-closed behavior**
Manually test that a route with no decorator returns `401` (not `403` or `200`). The guard returns `401` because `JwtAuthGuard` finds no public key and no token — it throws before `RolesGuard` even runs.

### Files

**Create:**
- `src/common/types/express.d.ts` (or `src/@types/express/index.d.ts`) — extends `Request.user`

**Modify:**
- `src/auth/guards/jwt-auth.guard.ts` — full implementation
- `src/auth/guards/roles.guard.ts` — full implementation
- `src/app.module.ts` — global APP_GUARD registration
- `src/app.controller.ts` — add `@Public()` to health-check route

### Deliverables
- Both guards are fully implemented and globally active.
- `GET /` returns `200` (public route).
- Any route without a decorator returns `401`.
- A route with `@Roles('admin')` and a valid `admin` token returns the route response.
- A route with `@Roles('admin')` and a valid `lecturer` token returns `403`.

### Verification Checklist

**Functional:**
- [ ] `GET /` (public) → `200` with no token.
- [ ] `GET /` with an expired token → `200` (public routes skip token parsing).
- [ ] Any undecorated route → `401`.
- [ ] Route with `@Roles('admin')` + valid admin token → passes guard.
- [ ] Route with `@Roles('admin')` + valid lecturer token → `403`.
- [ ] Route with `@Roles('admin')` + no token → `401` (JwtAuthGuard rejects before RolesGuard).
- [ ] Route with `@Roles('admin')` + malformed token → `401`.

**Security:**
- [ ] A forged JWT (wrong signature) → `401`.
- [ ] An expired JWT → `401`.
- [ ] A valid JWT with a `jti` in the Redis blacklist → `401` (requires Phase 5, but test stub exists).

**Edge cases:**
- [ ] `req.user` is undefined when a `@Public()` route handler runs — this is expected; services on public routes must not read `req.user`.
- [ ] Guard does not attempt Redis lookup for invalid/forged tokens (Redis is queried only after signature verification).

### Risks

| Risk | Mitigation |
|---|---|
| Guard order reversed (Roles before Jwt) | Always declare `JwtAuthGuard` first in the providers array |
| `getAllAndOverride` vs `get` on Reflector | Use `getAllAndOverride` to handle both class-level and method-level metadata; `get` only reads method-level |
| `context.getType()` branch written as `!== 'http'` | This silently passes all unknown context types (RPC, custom transports) — a fail-open gap. Use an explicit allowlist: `=== 'ws'` returns `true`; any other non-`'http'` type throws `UnauthorizedException`. |
| `JwtService.verifyAsync` exceptions swallowed silently | Wrap in try/catch, always throw `UnauthorizedException` — never let a verification error propagate as a 500 |

### Completion Criteria
- All 6 functional verification tests pass.
- `npx tsc --noEmit` passes.
- Application starts without errors with global guards active.

---

## Phase 4 — Core Authentication Flows (Login, Logout, Refresh)

### Goal
Implement the three authentication endpoints with full business logic: credential validation, token generation with cookie setting, logout with blacklisting, and refresh with token rotation.

### Prerequisites
- Phase 3 complete.
- Guards are globally active.
- `PrismaService` is injectable in `AuthService`.
- `bcrypt` is already a devDependency (confirmed from Phase 2 walkthrough). Move to `dependencies` if not already there.

### Tasks

**T4.1 — Create a private `generateTokens(userId, roleName)` helper in `AuthService`**
This helper:
1. Generates a `jti` using `crypto.randomUUID()`.
2. Signs an Access Token with `JwtService.signAsync()` using `jwt.secret` and `expiresIn: jwt.accessExpiresIn`. Payload: `{ sub: userId, role: roleName, jti }`.
3. Signs a Refresh Token with `JwtService.signAsync()` using `jwt.refreshSecret` and `expiresIn: jwt.refreshExpiresIn`. Payload: `{ sub: userId, jti: crypto.randomUUID() }` — RT has its own separate `jti`.
4. Returns `{ accessToken, refreshToken, atExp, rtExp }` where `atExp` and `rtExp` are the Unix expiry timestamps (decoded from the signed token or computed from `Date.now()`).

**T4.2 — Create a private `setAuthCookies(res, accessToken, refreshToken)` helper in `AuthService`**
Sets two cookies on the Express `Response` object:
- `access_token`: `httpOnly`, `secure` (production only), `sameSite: 'strict'`, `maxAge: 15 * 60 * 1000`, `path: '/'`.
- `refresh_token`: `httpOnly`, `secure` (production only), `sameSite: 'strict'`, `maxAge: 7 * 24 * 60 * 60 * 1000`, `path: '/auth/refresh'` — scope the RT cookie to the refresh endpoint only to limit exposure.

**T4.3 — Create a private `storeRefreshFingerprint(userId, refreshToken, ttlSeconds)` helper**
Computes `SHA-256(refreshToken)` using `crypto.createHash('sha256').update(refreshToken).digest('hex')` (Node.js built-in). Stores in Redis: `rt_fingerprint:<userId>` → fingerprint, TTL = `ttlSeconds`.

**T4.4 — Implement `AuthService.login(dto, res)`**

1. Find user by `username` using Prisma: `prisma.user.findUnique({ where: { username: dto.username }, include: { role: true } })`.
2. If not found, throw `UnauthorizedException('Invalid credentials')`. Use the same generic message regardless of whether the username or password is wrong — prevents username enumeration.
3. If `user.isActive === false`, throw `UnauthorizedException('Account is inactive')`.
   > **Architectural decision (see OD-3):** This message intentionally distinguishes an inactive account from an invalid credential. OWASP recommends using the same generic message for all failure cases to prevent username enumeration. This project consciously departs from that recommendation to improve operational usability (IT staff and users can distinguish "account exists but is disabled" from "wrong password"). This trade-off is acceptable here because: (a) the `@nestjs/throttler` rate limiter limits enumeration attempts, and (b) the system is an institutional intranet with a known, bounded user base. If security requirements change, the message must be unified to `'Invalid credentials'`.
4. Compare password: `bcrypt.compare(dto.password, user.password)`. If false, throw `UnauthorizedException('Invalid credentials')`.
5. Call `generateTokens(user.userId, user.role.roleName)`.
6. Call `storeRefreshFingerprint(user.userId, refreshToken, 7 * 24 * 60 * 60)`.
7. Call `setAuthCookies(res, accessToken, refreshToken)`.
8. Respond with `res.json({ message: 'Login successful', userId: user.userId, role: user.role.roleName })`. Do not include the token in the response body.

**T4.5 — Implement `AuthService.logout(jti, exp, userId, res)`**

1. Compute remaining AT lifetime: `ttl = Math.max(0, exp - Math.floor(Date.now() / 1000))`.
2. If `ttl > 0`, call `redisService.set('blacklist:' + jti, '1', ttl)`.
3. Delete RT fingerprint: `redisService.del('rt_fingerprint:' + userId)`.
4. Clear both cookies by calling `res.clearCookie('access_token', { path: '/' })` and `res.clearCookie('refresh_token', { path: '/auth/refresh' })`.
5. Respond with `res.json({ message: 'Logged out successfully' })`.

The controller must pass `req.user.jti`, `req.user.exp`, and `req.user.sub` to this method. These values come from the JWT payload attached by `JwtAuthGuard`.

**T4.6 — Implement `AuthService.refresh(refreshToken, res)`**

1. Verify the RT's JWT signature using `jwtService.verifyAsync(refreshToken, { secret: jwt.refreshSecret })`. On failure, throw `UnauthorizedException('Invalid refresh token')`.
2. Extract `userId` from the RT payload (`sub` field).
3. Compute fingerprint of the incoming RT: `SHA-256(refreshToken)`.
4. Fetch stored fingerprint from Redis: `redisService.get('rt_fingerprint:' + userId)`.
5. If not found or does not match the computed fingerprint, throw `UnauthorizedException('Refresh token reuse detected or session expired')`.
6. Fetch user and role from DB (needed to get `roleName`): `prisma.user.findUnique({ where: { userId }, include: { role: true } })`.
7. If not found or `isActive === false`, throw `UnauthorizedException`.
8. Generate new token pair: `generateTokens(userId, roleName)`.
9. Store new RT fingerprint (overwrites old): `storeRefreshFingerprint(userId, newRefreshToken, 7d)`.
10. Set new cookies: `setAuthCookies(res, newAccessToken, newRefreshToken)`.
11. Respond with `{ message: 'Token refreshed' }`.

**T4.7 — Wire controller endpoints to service**
- `POST /auth/login` — extract cookie-free request body as `LoginDto`, inject `@Res({ passthrough: false })` to get Express `Response`, call `authService.login(dto, res)`.
- `POST /auth/logout` — extract `req.user` from `@Req()`, call `authService.logout(req.user.jti, req.user.exp, req.user.sub, res)`.
- `POST /auth/refresh` — extract `refresh_token` from cookies using `@Req()`, call `authService.refresh(refreshToken, res)`.

**T4.8 — Extend `AuthController` with exception handling**
All auth endpoints must throw structured NestJS exceptions. The existing `HttpExceptionFilter` already formats them. No additional filter is required.

### Files

**Modify:**
- `src/auth/auth.service.ts` — full implementation
- `src/auth/auth.controller.ts` — full implementation

### Deliverables
- `POST /auth/login` with valid credentials sets two `HttpOnly` cookies and returns a JSON response.
- `POST /auth/logout` blacklists the current AT jti and clears cookies.
- `POST /auth/refresh` validates the RT fingerprint, rotates both tokens, and sets new cookies.

### Verification Checklist

**Functional:**
- [ ] Login with valid credentials → `200`, two `Set-Cookie` headers, JSON body with `userId` and `role`.
- [ ] Login with wrong password → `401`, same message as wrong username.
- [ ] Login with non-existent username → `401`, same message as wrong password.
- [ ] Login with inactive account → `401 Account is inactive`.
- [ ] Logout with valid token → `200`, two `Set-Cookie: ...; Expires=Thu, 01 Jan 1970` headers (clear cookies), AT `jti` in Redis blacklist.
- [ ] Refresh with valid RT cookie → `200`, new AT and RT cookies, new fingerprint in Redis.
- [ ] Refresh with tampered RT → `401`.
- [ ] Refresh with valid RT after logout (fingerprint deleted) → `401 session expired`.
- [ ] Refresh replay (second use of same RT after rotation) → `401 reuse detected`.

**Security:**
- [ ] Access Token cookie has `HttpOnly`, `SameSite=Strict`.
- [ ] In `NODE_ENV=production`, both cookies have `Secure` flag.
- [ ] RT cookie path is scoped to `/auth/refresh`.
- [ ] Login response body does not contain the token string.
- [ ] Wrong-password and wrong-username responses are indistinguishable (timing permitting).

**Edge cases:**
- [ ] Login with empty `password` → `400` from validation pipe (before reaching service).
- [ ] Refresh called with no RT cookie → `401 Invalid refresh token`.
- [ ] Refresh called with expired RT → `401 Invalid refresh token` (verifyAsync throws).
- [ ] Logout called twice with the same AT → second call: AT already blacklisted (Redis SET is idempotent, no error).

### Risks

| Risk | Mitigation |
|---|---|
| `@Res({ passthrough: false })` blocks NestJS from sending the response automatically | Use `passthrough: false` when calling `res.json()` manually, or `passthrough: true` and returning from the method — be consistent |
| RT cookie scoped to `/auth/refresh` — browser won't send it to other paths | This is intentional. Document it. Logout route must NOT need the RT cookie. |
| `bcrypt.compare` timing varies with password complexity | Acceptable for this load profile; document as known behavior |
| SHA-256 fingerprint collision probability | SHA-256 has 2^256 output space; probability is negligible |
| Redis unavailable during login → no fingerprint stored | Log error, still issue tokens, but RT rotation will fail on first refresh. Consider failing login entirely if Redis is required for session tracking. See Open Decisions §1. |

### Completion Criteria
- All 9 functional verification tests pass.
- Cookie flags verified in browser dev tools or `curl -I`.
- `npx tsc --noEmit` passes.

---

## Phase 5 — Redis Blacklist Integration

### Goal
Connect the Redis blacklist check in `JwtAuthGuard` to the live Redis instance and verify that revoked tokens are rejected. This phase validates the end-to-end revocation flow from `AuthService.logout()` through `JwtAuthGuard`.

### Prerequisites
- Phase 4 complete.
- `RedisService.exists()` is implemented.
- `AuthService.logout()` writes to `blacklist:<jti>`.

### Tasks

**T5.1 — Verify `JwtAuthGuard` blacklist step (implemented in Phase 3)**
The blacklist check in step 5 of `JwtAuthGuard.canActivate()` was structurally implemented in Phase 3 but could not be fully tested until `AuthService.logout()` was available. Re-run the verification checklist from Phase 3.

**T5.2 — Test the full revocation cycle**
Manually execute: login → use AT on a protected route → logout → attempt to use the same AT on the same route. The last call must return `401 Token has been revoked`.

**T5.3 — Test Redis TTL expiry**
Manually verify that the blacklist entry is removed automatically after the AT lifetime (15 minutes). Use `redis-cli TTL blacklist:<jti>` to confirm the TTL is set correctly.

**T5.4 — Test RT rotation and replay detection**
Manually execute: login → refresh (gets new AT + RT) → attempt to use the old RT again. Must return `401 Refresh token reuse detected or session expired`.

**T5.5 — Test Redis failure handling**
Stop the Redis container during a test request. Verify that `JwtAuthGuard` throws `UnauthorizedException` (fail-closed) rather than passing the request through or returning a 500. Verify the error is logged server-side.

### Files
No new files. This phase validates integration of files created in Phases 1–4.

### Deliverables
- End-to-end token revocation works.
- RT rotation replay detection works.
- Redis failure causes 401, not 500 or pass-through.

### Verification Checklist

**Functional:**
- [ ] Login → logout → use old AT → `401 Token has been revoked`.
- [ ] Login → refresh → use old RT → `401 reuse detected`.
- [ ] `redis-cli TTL blacklist:<jti>` returns a value between 1 and 900 (15 minutes in seconds) immediately after logout.
- [ ] After 15 minutes (or after manual `redis-cli DEL blacklist:<jti>`), the key is gone.

**Security:**
- [ ] Redis blacklist entry TTL never exceeds the AT's remaining lifetime.
- [ ] RT fingerprint is overwritten (not appended) on each rotation.

**Edge cases:**
- [ ] Redis container stopped → any protected request → `401` (not `500`, not pass-through).
- [ ] `jti` is missing from the AT payload → guard throws `UnauthorizedException` in step 5 (key is `blacklist:undefined` — treat as invalid).

### Risks

| Risk | Mitigation |
|---|---|
| Redis `SET` with TTL = 0 for already-expired tokens | `Math.max(0, ...)` in logout prevents negative TTL; if TTL is 0, skip the SET entirely |
| ioredis connection pool exhaustion under load | Configure `maxRetriesPerRequest` and connection timeout in `RedisService` constructor |

### Completion Criteria
- All 4 functional verification tests pass.
- Redis failure handling confirmed via manual test.

---

## Phase 6 — Security Hardening

### Goal
Apply the remaining security requirements: rate limiting on the login endpoint, CORS env variable, and document the production Redis and cookie configuration.

### Prerequisites
- Phase 5 complete.
- `@nestjs/throttler` is installed (added to `package.json` in Phase 1).

### Tasks

**T6.1 — Configure `ThrottlerModule` in `AppModule`**
Register `ThrottlerModule.forRoot()` with a global default rate limit (e.g., 100 requests per 60 seconds per IP). This default is permissive and applies to all routes.

**T6.2 — Apply strict throttling to `POST /auth/login`**
On the `login` method in `AuthController`, apply `@Throttle({ default: { limit: 5, ttl: 60000 } })`. This overrides the global limit: maximum 5 login attempts per IP per 60 seconds.

**T6.3 — Register `ThrottlerGuard` globally**
Add `{ provide: APP_GUARD, useClass: ThrottlerGuard }` to `AppModule.providers`. This must be declared **before** `JwtAuthGuard` in the providers array so it runs first.

> **Guard declaration order in `AppModule.providers`:**
> 1. `ThrottlerGuard` (rate limit — runs first)
> 2. `JwtAuthGuard` (authentication)
> 3. `RolesGuard` (authorization)

**T6.4 — Update CORS configuration in `main.ts`**
Replace the hardcoded `http://localhost:3000` with `configService.get<string>('cors.allowedOrigin')`. Inject `ConfigService` in `bootstrap()` using `app.get(ConfigService)`.

**T6.5 — Document production Redis hardening**
Add a comment block in `docker-compose.yml` documenting what must be changed before production deployment:
- Remove `ports: - "6379:6379"` (do not expose Redis to the host).
- Ensure `REDIS_PASSWORD` is set via a secrets manager, not a plaintext `.env` file.

**T6.6 — Document production cookie hardening**
The `setAuthCookies` method already conditionally sets `secure: NODE_ENV === 'production'`. Add a comment in `auth.service.ts` documenting that TLS termination at the load balancer must set `X-Forwarded-Proto: https` for this to work correctly behind a reverse proxy.

**T6.7 — Privilege change session invalidation**
In the user role-update service (when implemented), add a requirement: after an admin changes a user's role, call `redisService.del('rt_fingerprint:' + userId)` to force the user to re-authenticate. This is a design requirement — do not implement the user service here, but record this as a dependency comment in `RedisService` or in the user service stub.

### Files

**Modify:**
- `src/app.module.ts` — add `ThrottlerModule`, `ThrottlerGuard`
- `src/main.ts` — CORS origin from `ConfigService`
- `src/auth/auth.controller.ts` — `@Throttle` on login
- `docker/docker-compose.yml` — production comments
- `src/auth/auth.service.ts` — production cookie comment

### Deliverables
- Login endpoint rate-limited to 5 attempts per IP per minute.
- CORS origin reads from `ALLOWED_ORIGIN` env variable.
- All security configuration is documented for production deployment.

### Verification Checklist

**Functional:**
- [ ] 6th login attempt from same IP within 60 seconds → `429 Too Many Requests`.
- [ ] 1st attempt after the 60-second window resets → `401` (wrong creds) not `429`.
- [ ] `ALLOWED_ORIGIN=http://localhost:3001 npm run start:dev` → CORS `Access-Control-Allow-Origin: http://localhost:3001` on responses.
- [ ] `ALLOWED_ORIGIN` missing from env → application fails startup with validation error.

**Security:**
- [ ] Rate limiter uses IP-based key, not token-based (login is `@Public()` so no token exists).
- [ ] Throttler does not affect non-login routes (global default is permissive).

**Edge cases:**
- [ ] Rate limit counter resets correctly after TTL window expires.
- [ ] `ThrottlerGuard` declared before `JwtAuthGuard` — verify order in providers array.

### Risks

| Risk | Mitigation |
|---|---|
| `ThrottlerGuard` blocks non-login routes if global limit is too strict | Set a permissive global limit; tighten only on `/auth/login` |
| IP detection behind a reverse proxy returns the proxy IP | Configure `ThrottlerModule` with `ttl` and use `X-Forwarded-For` header; document this for production |
| `ALLOWED_ORIGIN` env variable not set in CI → startup failure | Add `ALLOWED_ORIGIN` to CI environment variables |

### Completion Criteria
- Rate limiting verified manually.
- CORS origin loaded from env.
- `npx tsc --noEmit` passes.

---

## Phase 7 — Route Audit E2E Test & Comprehensive Testing

### Goal
Implement the E2E route coverage test (route audit), unit tests for all auth components, and integration tests for all authentication flows. This phase ensures the security guarantees established in previous phases are regression-tested.

### Prerequisites
- All Phases 1–6 complete.
- Jest and `@nestjs/testing` available (already in devDependencies).
- `supertest` available (already in devDependencies).

### Tasks

**T7.1 — Route Audit E2E Test (`test/route-audit.e2e-spec.ts`)**
This test replaces the runtime bootstrap audit. It:
1. Boots the full application using `Test.createTestingModule()` with `AppModule`.
2. Imports `DiscoveryModule` into the test module.
3. Injects `DiscoveryService` and `MetadataScanner`.
4. Iterates `discoveryService.getControllers()`.
5. For each controller, iterates `metadataScanner.getAllMethodNames(Object.getPrototypeOf(instance))`.
6. For each method, uses `Reflect.getMetadata(IS_PUBLIC_KEY, handler)` and `Reflect.getMetadata(ROLES_KEY, handler)`.
7. Asserts that every handler has at least one of the two decorators present.
8. Fails the test with a descriptive message listing every undecorated handler.

This test runs in CI and must pass before any deployment. It does not run at application bootstrap.

**T7.2 — Unit tests: `AuthService`**

| Test | Input | Expected |
|---|---|---|
| login — valid credentials | valid username/password | tokens generated, cookies set, RT fingerprint in Redis |
| login — wrong password | valid username, wrong password | `UnauthorizedException('Invalid credentials')` |
| login — unknown username | unknown username | `UnauthorizedException('Invalid credentials')` |
| login — inactive account | inactive user | `UnauthorizedException('Account is inactive')` |
| logout — valid | jti, exp, userId | AT jti in Redis blacklist, RT fingerprint deleted, cookies cleared |
| logout — AT already expired | exp in past | blacklist SET skipped (TTL would be 0), fingerprint still deleted |
| refresh — valid | valid RT, matching fingerprint | new tokens generated, new fingerprint stored |
| refresh — tampered RT | invalid JWT | `UnauthorizedException('Invalid refresh token')` |
| refresh — fingerprint mismatch | valid JWT, wrong fingerprint | `UnauthorizedException('Refresh token reuse detected…')` |
| refresh — inactive user | valid RT, user deactivated mid-session | `UnauthorizedException` |

**T7.3 — Unit tests: `JwtAuthGuard`**

| Test | Setup | Expected |
|---|---|---|
| Public route | `IS_PUBLIC_KEY = true` on handler | `canActivate` returns `true` without touching Redis |
| No token | No cookie | throws `UnauthorizedException` |
| Invalid token | Malformed JWT | throws `UnauthorizedException` |
| Expired token | JWT with past `exp` | throws `UnauthorizedException` |
| Blacklisted token | Valid JWT, `jti` in Redis | throws `UnauthorizedException` |
| Valid token | Valid JWT, not blacklisted | returns `true`, `req.user` populated |
| WS context | `context.getType() === 'ws'` | returns `true` immediately |
| Unknown context type | `context.getType()` is not `'http'` or `'ws'` | throws `UnauthorizedException('Unsupported execution context')` |
| Redis failure | Redis throws | throws `UnauthorizedException` (fail-closed) |

**T7.4 — Unit tests: `RolesGuard`**

| Test | Setup | Expected |
|---|---|---|
| No roles metadata | No `@Roles` on handler | returns `true` |
| Role matches | `@Roles('admin')`, `req.user.role = 'admin'` | returns `true` |
| Role mismatch | `@Roles('admin')`, `req.user.role = 'lecturer'` | throws `ForbiddenException` |
| Multiple roles | `@Roles('admin','lecturer')`, `req.user.role = 'lecturer'` | returns `true` |

**T7.5 — E2E tests: Authentication flows (`test/auth.e2e-spec.ts`)**
Test the full HTTP round-trip using `supertest` against a real running application (in-memory database mock or test DB):

| Flow | Steps | Expected |
|---|---|---|
| Login success | POST /auth/login (valid creds) | 200, Set-Cookie headers |
| Login failure | POST /auth/login (wrong password) | 401 |
| Login rate limit | POST /auth/login × 6 | 6th → 429 |
| Access protected route | Login → GET /protected | 200 |
| Access after logout | Login → Logout → GET /protected | 401 |
| Token refresh | Login → Refresh → GET /protected | 200 with new token |
| Refresh replay | Login → Refresh → Refresh (old RT) | 401 reuse |
| Role enforcement | Login as student → GET /admin-only | 403 |
| Admin bypass | Login as admin → any route | passes guard |

**T7.6 — E2E tests: Ownership validation stubs**
Document the ownership test cases in a comment block within `auth.e2e-spec.ts`. These will be implemented when each domain service is built. Record the test shape now so ownership checks are not forgotten:

```
// OWNERSHIP TESTS — implement when each service exists:
// R1: Lecturer A cannot PATCH /class-sections/:id owned by Lecturer B
// R2: Lecturer A cannot PATCH /disputes/:id for Lecturer B's section
// R3: Student A cannot GET /attendance for enrollmentId owned by Student B
// R5: Student A cannot GET /enrollments/:id owned by Student B
// R6: Lecturer A cannot POST /sessions/:id/start for Lecturer B's section
// R7: Lecturer A cannot GET /attendance for a section owned by Lecturer B
```

### Files

**Create:**
- `test/route-audit.e2e-spec.ts`
- `test/auth.e2e-spec.ts`
- `src/auth/auth.service.spec.ts`
- `src/auth/guards/jwt-auth.guard.spec.ts`
- `src/auth/guards/roles.guard.spec.ts`

### Deliverables
- Route audit test passes — every HTTP handler has either `@Public()` or `@Roles(...)`.
- All unit tests pass.
- All E2E authentication flow tests pass.
- `npm run test:cov` reports ≥ 80% coverage for `src/auth/`.

### Verification Checklist

**Route audit:**
- [ ] Adding a new undecorated route to any controller causes `route-audit.e2e-spec.ts` to fail.
- [ ] Decorating the new route with `@Public()` or `@Roles(...)` makes the test pass again.

**Unit tests:**
- [ ] `AuthService` spec: all 10 cases pass.
- [ ] `JwtAuthGuard` spec: all 8 cases pass.
- [ ] `RolesGuard` spec: all 4 cases pass.

**E2E tests:**
- [ ] All 9 E2E flow tests pass.
- [ ] `npm run test:cov` → `src/auth/**` coverage ≥ 80%.

**Security:**
- [ ] Refresh replay correctly returns `401`, not `200`.
- [ ] Rate limiter triggers on the 6th login attempt, not the 5th.

### Risks

| Risk | Mitigation |
|---|---|
| E2E tests require a live database | Use `test/jest-e2e.json` with a separate test DB or mock `PrismaService` |
| Route audit test finds non-controller providers | Filter only controllers using `wrapper.metatype !== undefined && !wrapper.isAlias` |
| `MetadataScanner.getAllMethodNames` returns lifecycle hooks (`onModuleInit` etc.) | These will not have `@Public()` or `@Roles()` — filter by checking if the method also has an HTTP method decorator (route handler check) |

### Completion Criteria
- `npm run test` passes (all unit tests).
- `npm run test:e2e` passes (all E2E tests).
- Coverage threshold met.
- Route audit E2E test passes with all existing routes decorated.

---

## Open Decisions

### OD-1 — Redis Unavailability During Login

**Question:** If Redis is unavailable when `AuthService.login()` tries to store the RT fingerprint, should the login succeed (degraded mode) or fail?

**Context:** Login involves one Redis write and one HTTP response action. The Redis write stores the RT fingerprint (`storeRefreshFingerprint`). The HTTP response action sets two `HttpOnly` cookies via `Set-Cookie` headers (`setAuthCookies`). Cookie-setting is not a Redis operation. If the Redis write fails before the cookies are set, the user has no tokens and no session — a clean failure. If Redis fails after `generateTokens()` but before `storeRefreshFingerprint()` completes, the tokens are generated in memory but no cookies are written yet, so the user receives no credentials.

**Options:**

| Option | Behavior | Trade-off |
|---|---|---|
| **A — Fail login** | Throw `ServiceUnavailableException` if Redis write fails | Strict: no token issued without server-side tracking. Users cannot log in if Redis is down. |
| **B — Allow login, skip RT** | Issue tokens, log error, skip fingerprint | Degraded: users get tokens but cannot refresh. Their session lasts only 15 minutes. |
| **C — Allow login, issue only AT** | Issue only Access Token (no RT) if Redis is down | Hybrid: session is ephemeral; user must log in again after 15 minutes. |

**Recommendation:** **Option A** — fail login if Redis is unavailable. This project handles biometric attendance data; a degraded token-tracking state is not acceptable. Redis should be a high-availability deployment concern, not a code-level workaround.

> **Business input required:** Does the institution require attendance to continue functioning during a Redis outage? If yes, choose Option B.

---

### OD-2 — Route Audit: E2E Test vs Runtime Bootstrap Audit

**Question:** The review recommended replacing the runtime bootstrap audit with an E2E test. Should a lightweight runtime audit also be kept as a safety net?

**Context:** The E2E test catches undecorated routes in CI. A runtime audit (gated on `NODE_ENV !== 'production'`) would also catch them during local development, before a commit. Both can coexist.

**Options:**

| Option | When it catches the error | Risk |
|---|---|---|
| **A — E2E test only** | In CI/CD pipeline | Developer may not notice until push |
| **B — Runtime audit only** | At local `npm run start:dev` | Risk of crashing prod if `NODE_ENV` check is forgotten |
| **C — Both (E2E + runtime audit gated on `NODE_ENV !== 'production'`)** | Locally at startup AND in CI | Slightly more code; safest DX |

**Recommendation:** **Option C** — implement both. The runtime audit provides instant local feedback. The E2E test provides CI enforcement. The `NODE_ENV !== 'production'` gate on the runtime audit prevents production startup failures. Both use the same `DiscoveryService` + `MetadataScanner.getAllMethodNames()` pattern.

> **No business input required.** This is a developer experience decision.

---

### OD-3 — Inactive Account Error Message vs Username Enumeration

**Question:** Should the login flow return a distinct `'Account is inactive'` message, or should all failure cases return a single generic `'Invalid credentials'` message?

**Context:** OWASP Authentication Cheat Sheet explicitly states that returning different error messages for different failure reasons (non-existent account, wrong password, inactive/locked account) creates an account enumeration vulnerability. An attacker can probe any username and, upon receiving `'Account is inactive'`, confirm that the account exists without knowing the password.

**The current plan deliberately departs from the strict OWASP recommendation** (see T4.4 step 3). This is not an oversight — it is a documented trade-off.

**Rationale for the departure:**
1. The system is a **closed institutional intranet** with a bounded, known user base (campus staff and students). The attacker model is not an anonymous internet adversary; it is a malicious insider with existing institutional access.
2. The `@nestjs/throttler` rate limiter on `/auth/login` (5 attempts/60 seconds per IP) significantly limits the speed of any enumeration attempt.
3. Distinguishing `'Account is inactive'` is **operationally valuable**: users immediately know to contact IT rather than repeatedly failing with the wrong password, reducing support overhead.
4. All failed login attempts are logged server-side regardless of reason, enabling anomaly detection.

**Options:**

| Option | Message | OWASP Compliance | UX |
|---|---|---|---|
| **A — Generic (strict OWASP)** | `'Invalid credentials'` for all failures | ✅ Fully compliant | Poor — user doesn't know why they can't log in |
| **B — Distinct inactive message (current plan)** | `'Account is inactive'` for locked accounts | ⚠️ Documented departure | Better — user knows to contact IT |

**Current plan position:** **Option B**, with rate limiting and server-side logging as compensating controls.

> **Business input required:** If the security team or compliance framework requires strict OWASP adherence, switch to Option A — return `'Invalid credentials'` for all failure reasons including inactive accounts, and rely solely on server-side logs for operational visibility.

---

### OD-4 — Single Active Session Per User vs Multi-Device Support

**Question:** Should the system support multiple concurrent sessions across devices, or is one active session per user the intended behavior?

**Context:** The current Redis key schema stores the Refresh Token fingerprint as:
```
rt_fingerprint:<userId>  →  SHA-256(refreshToken)
```

Because the key is keyed only by `userId`, each new login **overwrites the previous fingerprint**. This means:
- A user who logs in on Device A and then logs in on Device B will invalidate Device A's session. Device A's next refresh call will return `401 session expired` (fingerprint mismatch).
- A user can only have **one active authenticated session at a time**, across all devices.

This is not a bug — it is a direct, deterministic consequence of the `rt_fingerprint:<userId>` key design. **The behavior is intentional** in the current plan, but it has never been stated explicitly as a product requirement.

**Implications:**
- Simplest possible server-side session model — no session enumeration, no revocation list per user.
- Provides an automatic implicit logout of all other devices on each new login — a useful security property for shared/lab computers.
- If a lecturer is logged in on their laptop and opens the app on their phone, the laptop will silently lose its session on the next token refresh.

**Alternatives:**

| Option | Key schema | Concurrent sessions | Complexity |
|---|---|---|---|
| **A — Single session (current plan)** | `rt_fingerprint:<userId>` | ❌ Only 1 | Minimal |
| **B — Multi-device** | `rt_fingerprint:<userId>:<deviceId>` | ✅ Multiple | Requires device ID generation on login and logout-from-all-devices endpoint |
| **C — Named sessions** | `rt_fingerprint:<userId>:<sessionId>` | ✅ Multiple, nameable | Requires session management UI and per-session revocation |

**Current plan position:** **Option A** — single active session per user. This is the simplest model and appropriate for a campus attendance system where users typically operate on one device. If multi-device is required, the key schema must change before implementation begins, as retrofitting it later requires modifying the login, refresh, and logout flows simultaneously.

> **Business/product input required:** Does the institution require students or staff to be authenticated concurrently on multiple devices (e.g., phone + laptop)? If yes, choose Option B before Phase 4 is implemented.

---



| Phase | Description | Duration estimate | Blocking |
|---|---|---|---|
| Phase 1 | Infrastructure & Environment | 0.5 day | Phases 2–7 |
| Phase 2 | AuthModule skeleton, decorators, types | 1 day | Phases 3–7 |
| Phase 3 | JwtAuthGuard, RolesGuard, global registration | 1 day | Phases 4–7 |
| Phase 4 | Login, logout, refresh flows | 1.5 days | Phases 5–7 |
| Phase 5 | Redis blacklist integration | 0.5 day | Phase 7 |
| Phase 6 | Security hardening (throttler, CORS) | 0.5 day | Phase 7 |
| Phase 7 | Route audit + full test suite | 1.5 days | — |
| **Total** | | **~6.5 days** | |

---

## Dependency Graph

```
Phase 1 (Infrastructure)
    │
    ▼
Phase 2 (Skeleton & Types)
    │
    ▼
Phase 3 (Guards & Global Registration)
    │
    ▼
Phase 4 (Login / Logout / Refresh)
    │
    ├──► Phase 5 (Redis Blacklist Validation)
    │
    └──► Phase 6 (Security Hardening)
              │
              ▼
         Phase 7 (Testing)
              ▲
              │
         Phase 5 ──────────────────────┘
```

Phases 5 and 6 can be developed in parallel after Phase 4 completes. Phase 7 depends on all preceding phases.

---

## Final Implementation Sequence Recommendation

```
1.  Phase 1  — Install packages, add env vars, create RedisModule/Service
2.  Phase 2  — Scaffold all auth files: module, controller, service, decorators, types, DTOs, guard stubs
3.  Phase 3  — Implement JwtAuthGuard and RolesGuard; register globally; decorate AppController
4.  Phase 4  — Implement login, logout, refresh in AuthService and wire AuthController
5.  Phase 5  — Integration-test Redis blacklist and RT rotation
6.  Phase 6  — Configure ThrottlerModule, CORS env var, production documentation
7.  Phase 7  — Route audit E2E test, unit tests, full auth flow E2E tests
```

Each phase ends with a `npx tsc --noEmit` check and the phase-specific verification checklist. A phase is not complete until its Completion Criteria are fully met.
