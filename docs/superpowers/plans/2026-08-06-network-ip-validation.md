# Network IP Validation Service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `NetworkService` that checks a client IP against the `allowed_network` CIDR whitelist, using Redis as a cache-first layer with DB fallback.

**Architecture:** New `backend/src/network/` module following the existing `auth/` / `redis/` module pattern. `NetworkService.isIpAllowed(ip)` loads the allowed CIDR list (Redis `allowed_networks:list` → on miss/corrupt/error falls back to Prisma → best-effort `SET` with 300s TTL), then matches the IP against each CIDR via `ipaddr.js`. DB errors propagate (fail-closed so callers can deny check-in); Redis errors are non-fatal because the cache is an optimization, not a security gate.

**Tech Stack:** NestJS 11, ioredis (`RedisService` global module), Prisma 7 (`allowed_network` model), `ipaddr.js@^2.5.0` (bundled TypeScript types — no `@types` package).

## Global Constraints

- TypeScript `module` / `moduleResolution: nodenext`, `esModuleInterop: true`, `allowSyntheticDefaultImports: true` → use `import ipaddr from 'ipaddr.js'` for the `export =` CJS module.
- Jest unit config: `rootDir: src`, `testRegex: .*\.spec\.ts$`, ts-jest. Spec files live beside their source.
- `PrismaService.allowedNetwork` is the camelCase accessor (table `allowed_network` via `@@map`). Load rows with `findMany({ select: { ipAddress: true } })`.
- `RedisService` (global module) exposes `get(key)`, `set(key, value, ttlSeconds)`, `del(key)`, `exists(key)`. `set` silently skips when `ttlSeconds <= 0`.
- Fail-closed security contract (mirrors `auth.service.ts`): a DB read error must propagate; a Redis get/set error must be logged and skipped, never thrown.
- `npm run lint` in `backend/` runs eslint with `--fix` (mutates files). Run `lint` and `build` after each task.
- **No `git commit` steps — the user stages and commits manually.**
- Seed data for reference: `allowed_network` rows `172.16.0.0/12` ("Campus-LAN-A") and `10.10.0.0/16` ("Campus-LAN-B").

---

### Task 1: Add `ipaddr.js` dependency

**Files:**
- Modify: `backend/package.json` (via npm)

- [ ] **Step 1: Install the dependency**

Run in `backend/`:
```bash
npm install ipaddr.js
```
Expected: adds `"ipaddr.js": "^2.5.0"` to `dependencies`. No `@types/ipaddr.js` needed — the package ships `lib/ipaddr.d.ts`.

- [ ] **Step 2: Verify the installed API**

Run:
```bash
node -e "const ipaddr=require('ipaddr.js'); console.log(ipaddr.parse('127.0.0.1').kind())"
```
Expected: `ipv4`

---

### Task 2: `cidr.utils.ts` + spec

**Files:**
- Create: `backend/src/network/cidr.utils.ts`
- Test: `backend/src/network/cidr.utils.spec.ts`

**Interfaces:**
- Consumes: `ipaddr.js`
- Produces:
  - `isValidCidr(cidr: string): boolean` — true when `cidr` is a parseable CIDR.
  - `ipInCidr(ip: string, cidr: string): boolean` — true when `ip` falls within `cidr`; false for malformed IP/CIDR and for cross-family (IPv6 vs IPv4) comparisons.

- [ ] **Step 1: Write the failing test**

Create `backend/src/network/cidr.utils.spec.ts`:

```ts
import { ipInCidr, isValidCidr } from './cidr.utils';

describe('cidr.utils', () => {
  describe('isValidCidr()', () => {
    it('accepts a well-formed IPv4 CIDR', () => {
      expect(isValidCidr('172.16.0.0/12')).toBe(true);
    });

    it('accepts a host-only /32 CIDR', () => {
      expect(isValidCidr('192.168.1.5/32')).toBe(true);
    });

    it('rejects a non-CIDR string', () => {
      expect(isValidCidr('not-a-cidr')).toBe(false);
    });

    it('rejects an out-of-range prefix length', () => {
      expect(isValidCidr('172.16.0.0/99')).toBe(false);
    });
  });

  describe('ipInCidr()', () => {
    it('returns true when the IP is inside the CIDR', () => {
      expect(ipInCidr('172.16.3.9', '172.16.0.0/12')).toBe(true);
    });

    it('returns false when the IP is outside the CIDR', () => {
      expect(ipInCidr('8.8.8.8', '172.16.0.0/12')).toBe(false);
    });

    it('returns true for the exact subnet base address', () => {
      expect(ipInCidr('172.16.0.0', '172.16.0.0/12')).toBe(true);
    });

    it('returns true for the last host address in the range', () => {
      expect(ipInCidr('10.10.255.255', '10.10.0.0/16')).toBe(true);
    });

    it('returns false for an invalid IP string', () => {
      expect(ipInCidr('999.999.999.999', '172.16.0.0/12')).toBe(false);
    });

    it('returns false for a malformed CIDR', () => {
      expect(ipInCidr('172.16.3.9', 'not-a-cidr')).toBe(false);
    });

    it('returns false for an IPv6 IP against an IPv4 range', () => {
      expect(ipInCidr('fe80::1', '172.16.0.0/12')).toBe(false);
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run in `backend/`:
```bash
npm test -- src/network/cidr.utils.spec.ts
```
Expected: FAIL — `Cannot find module './cidr.utils'`.

- [ ] **Step 3: Write the implementation**

Create `backend/src/network/cidr.utils.ts`:

```ts
import ipaddr from 'ipaddr.js';

/**
 * True when `cidr` is a well-formed CIDR string (e.g. "172.16.0.0/12").
 */
export function isValidCidr(cidr: string): boolean {
  return ipaddr.isValidCIDR(cidr);
}

/**
 * True when `ip` falls within `cidr`.
 * Malformed IPs/CIDRs and cross-family comparisons (IPv6 vs IPv4 range)
 * return false rather than throwing, so callers can safely iterate a list.
 */
export function ipInCidr(ip: string, cidr: string): boolean {
  let addr: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    addr = ipaddr.parse(ip);
  } catch {
    return false;
  }

  let prefix: ipaddr.IPv4 | ipaddr.IPv6;
  let bits: number;
  try {
    [prefix, bits] = ipaddr.parseCIDR(cidr);
  } catch {
    return false;
  }

  try {
    return addr.match(prefix, bits);
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run:
```bash
npm test -- src/network/cidr.utils.spec.ts
```
Expected: PASS (11 tests).

---

### Task 3: `NetworkService` + spec

**Files:**
- Create: `backend/src/network/network.constants.ts`
- Create: `backend/src/network/network.service.ts`
- Test: `backend/src/network/network.service.spec.ts`

**Interfaces:**
- Consumes:
  - `RedisService` — `get`, `set`, `del`
  - `PrismaService` — `allowedNetwork.findMany`
  - `isValidCidr`, `ipInCidr` from `./cidr.utils`
  - `NETWORK_CACHE_KEY`, `NETWORK_CACHE_TTL_SECONDS` from `./network.constants`
- Produces:
  - `class NetworkService`
  - `isIpAllowed(ip: string): Promise<boolean>` — true when `ip` matches any configured allowed network CIDR. Rejects (propagates) on DB read failure so callers can deny fail-closed.
  - `invalidateCache(): Promise<void>` — deletes the cache key; propagates Redis errors so an admin-triggered invalidation cannot be silently ignored.

- [ ] **Step 1: Write the failing test**

Create `backend/src/network/network.service.spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { NetworkService } from './network.service';
import { NETWORK_CACHE_KEY } from './network.constants';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('NetworkService', () => {
  let service: NetworkService;
  let prisma: jest.Mocked<PrismaService>;
  let redis: jest.Mocked<RedisService>;

  const CACHED_CIDRS = ['172.16.0.0/12', '10.10.0.0/16'];

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NetworkService,
        {
          provide: RedisService,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            allowedNetwork: {
              findMany: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get(NetworkService);
    prisma = module.get(PrismaService);
    redis = module.get(RedisService);
  });

  describe('isIpAllowed()', () => {
    it('returns true when the IP is inside a cached CIDR, without touching the DB', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('172.16.3.9')).resolves.toBe(true);
      expect(prisma.allowedNetwork.findMany).not.toHaveBeenCalled();
    });

    it('returns false when the IP is outside all cached CIDRs', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('8.8.8.8')).resolves.toBe(false);
    });

    it('cache miss: loads CIDRs from the DB, warms the cache, and answers', async () => {
      redis.get.mockResolvedValue(null);
      prisma.allowedNetwork.findMany.mockResolvedValue([
        { networkId: 'n-1', networkName: 'Campus-LAN-A', ipAddress: '172.16.0.0/12' },
        { networkId: 'n-2', networkName: 'Campus-LAN-B', ipAddress: '10.10.0.0/16' },
      ]);

      await expect(service.isIpAllowed('10.10.4.4')).resolves.toBe(true);
      expect(redis.set).toHaveBeenCalledWith(
        NETWORK_CACHE_KEY,
        JSON.stringify(CACHED_CIDRS),
        expect.any(Number),
      );
    });

    it('corrupted cache value: falls back to the DB', async () => {
      redis.get.mockResolvedValue('{not json');
      prisma.allowedNetwork.findMany.mockResolvedValue([
        { networkId: 'n-2', networkName: 'Campus-LAN-B', ipAddress: '10.10.0.0/16' },
      ]);

      await expect(service.isIpAllowed('10.10.9.9')).resolves.toBe(true);
    });

    it('non-array cache value: falls back to the DB', async () => {
      redis.get.mockResolvedValue(JSON.stringify({ unexpected: 'shape' }));
      prisma.allowedNetwork.findMany.mockResolvedValue([
        { networkId: 'n-1', networkName: 'Campus-LAN-A', ipAddress: '172.16.0.0/12' },
      ]);

      await expect(service.isIpAllowed('172.16.1.1')).resolves.toBe(true);
    });

    it('Redis GET failure: still validates via the DB (cache is not a gate)', async () => {
      redis.get.mockRejectedValue(new Error('ECONNREFUSED'));
      prisma.allowedNetwork.findMany.mockResolvedValue([
        { networkId: 'n-1', networkName: 'Campus-LAN-A', ipAddress: '172.16.0.0/12' },
      ]);

      await expect(service.isIpAllowed('172.16.1.1')).resolves.toBe(true);
    });

    it('Redis SET failure: does not fail the request', async () => {
      redis.get.mockResolvedValue(null);
      redis.set.mockRejectedValue(new Error('ECONNREFUSED'));
      prisma.allowedNetwork.findMany.mockResolvedValue([
        { networkId: 'n-1', networkName: 'Campus-LAN-A', ipAddress: '172.16.0.0/12' },
      ]);

      await expect(service.isIpAllowed('172.16.1.1')).resolves.toBe(true);
    });

    it('DB failure: propagates so callers can deny (fail-closed)', async () => {
      redis.get.mockResolvedValue(null);
      prisma.allowedNetwork.findMany.mockRejectedValue(new Error('DB down'));

      await expect(service.isIpAllowed('172.16.1.1')).rejects.toThrow('DB down');
    });

    it('skips malformed CIDR rows and still evaluates the valid ones', async () => {
      redis.get.mockResolvedValue(null);
      prisma.allowedNetwork.findMany.mockResolvedValue([
        { networkId: 'n-bad', networkName: 'Broken', ipAddress: 'not-a-cidr' },
        { networkId: 'n-ok', networkName: 'Campus-LAN-B', ipAddress: '10.10.0.0/16' },
      ]);

      await expect(service.isIpAllowed('10.10.4.4')).resolves.toBe(true);
    });

    it('returns false when every configured CIDR is malformed', async () => {
      redis.get.mockResolvedValue(JSON.stringify(['not-a-cidr']));

      await expect(service.isIpAllowed('172.16.3.9')).resolves.toBe(false);
    });

    it('returns false for an IPv6 client IP (no IPv6 ranges configured)', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('fe80::1')).resolves.toBe(false);
    });

    it('returns false for an invalid IP string', async () => {
      redis.get.mockResolvedValue(JSON.stringify(CACHED_CIDRS));

      await expect(service.isIpAllowed('999.999.999.999')).resolves.toBe(false);
    });
  });

  describe('invalidateCache()', () => {
    it('deletes the cache key', async () => {
      await service.invalidateCache();
      expect(redis.del).toHaveBeenCalledWith(NETWORK_CACHE_KEY);
    });

    it('propagates a Redis failure (invalidation must not be silently ignored)', async () => {
      redis.del.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(service.invalidateCache()).rejects.toThrow('ECONNREFUSED');
    });
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:
```bash
npm test -- src/network/network.service.spec.ts
```
Expected: FAIL — `Cannot find module './network.service'`.

- [ ] **Step 3: Write the implementation**

Create `backend/src/network/network.constants.ts`:

```ts
export const NETWORK_CACHE_KEY = 'allowed_networks:list';
export const NETWORK_CACHE_TTL_SECONDS = 300;
```

Create `backend/src/network/network.service.ts`:

```ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ipInCidr, isValidCidr } from './cidr.utils';
import { NETWORK_CACHE_KEY, NETWORK_CACHE_TTL_SECONDS } from './network.constants';

/**
 * NetworkService — checks a client IP against the allowed_network CIDR
 * whitelist (Layer 1 of the three-layer check-in validation).
 *
 * Cache-first contract:
 *  - Redis GET/SET failures are logged and skipped — the cache is an
 *    optimization, not a security gate, so we fall back to the DB.
 *  - A DB read failure PROPAGATES (fail-closed) so the caller can deny the
 *    check-in. Verifying against a stale or empty list is never allowed.
 */
@Injectable()
export class NetworkService {
  private readonly logger = new Logger(NetworkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * True when `ip` falls within any configured allowed network CIDR.
   * Rejects on DB failure (fail-closed).
   */
  async isIpAllowed(ip: string): Promise<boolean> {
    const cidrs = await this.getAllowedCidrs();

    for (const cidr of cidrs) {
      if (!isValidCidr(cidr)) {
        this.logger.warn(`Skipping malformed allowed_network CIDR: ${cidr}`);
        continue;
      }
      if (ipInCidr(ip, cidr)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Drop the cached CIDR list. Propagates Redis errors so an admin-triggered
   * invalidation is never silently lost.
   */
  async invalidateCache(): Promise<void> {
    await this.redis.del(NETWORK_CACHE_KEY);
  }

  private async getAllowedCidrs(): Promise<string[]> {
    let cached: string | null = null;
    try {
      cached = await this.redis.get(NETWORK_CACHE_KEY);
    } catch {
      this.logger.warn('Redis GET failed for allowed networks; falling back to DB');
    }

    if (cached !== null) {
      try {
        const parsed: unknown = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.every((c) => typeof c === 'string')) {
          return parsed;
        }
      } catch {
        this.logger.warn(`Corrupted ${NETWORK_CACHE_KEY} value; reloading from DB`);
      }
    }

    const rows = await this.prisma.allowedNetwork.findMany({
      select: { ipAddress: true },
    });
    const cidrs = rows.map((row) => row.ipAddress);

    try {
      await this.redis.set(NETWORK_CACHE_KEY, JSON.stringify(cidrs), NETWORK_CACHE_TTL_SECONDS);
    } catch {
      this.logger.warn('Redis SET failed for allowed networks; continuing without cache');
    }

    return cidrs;
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run:
```bash
npm test -- src/network/network.service.spec.ts
```
Expected: PASS (14 tests).

---

### Task 4: Module wiring

**Files:**
- Create: `backend/src/network/network.module.ts`
- Modify: `backend/src/app.module.ts` (add `NetworkModule` to imports)

**Interfaces:**
- Consumes: `NetworkService`
- Produces: `NetworkModule` exporting `NetworkService` for future consumers (e.g., the attendance check-in processor).

- [ ] **Step 1: Create the module**

Create `backend/src/network/network.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { NetworkService } from './network.service';

@Module({
  providers: [NetworkService],
  exports: [NetworkService],
})
export class NetworkModule {}
```

- [ ] **Step 2: Register it in the app**

In `backend/src/app.module.ts`, add `NetworkModule` to the `imports` array (after `RedisModule`, keeping `RedisModule` before any module that depends on it):

```ts
    DatabaseModule,
    RedisModule,
    NetworkModule,
    AttendanceModule,
    AuthModule,
```

- [ ] **Step 3: Verify the full suite**

Run in `backend/`:
```bash
npm test -- src/network
npm run lint
npm run build
```
Expected: `network` unit tests PASS; eslint exits 0; `nest build` compiles with no type errors.

Note: the `route-audit.e2e-spec.ts` suite is unaffected — this module adds no HTTP routes. No migration or seed changes are required (`allowed_network` schema is unchanged).

---

## Self-Review

**Spec coverage:**
- Redis cache-first with DB fallback → Task 3 `getAllowedCidrs()`. ✓
- CIDR matching against `allowed_network` → Task 2 `ipInCidr()` + Task 3 `isIpAllowed()`. ✓
- Fail-closed on DB error, Redis as optimization → Task 3 + Global Constraints. ✓
- Module wiring → Task 4. ✓
- Dependency → Task 1. ✓

**Placeholder scan:** every code step contains full, runnable code; no TBDs. ✓

**Type consistency:** `NETWORK_CACHE_KEY`, `NETWORK_CACHE_TTL_SECONDS`, `isValidCidr`, `ipInCidr`, `isIpAllowed`, `invalidateCache` are defined in Task 2/3 and reused identically in tests and module wiring. ✓
