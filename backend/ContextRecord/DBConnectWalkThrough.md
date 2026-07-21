# Walkthrough — PostgreSQL Database Connection (Phase 0 Complete)

## What Was Done

The NestJS backend is now fully wired to the running PostgreSQL Docker instance using **Prisma 7** as the single schema authority (Option A).

---

## Files Changed

| File | Action | Purpose |
|---|---|---|
| `.env` | **NEW** | DB credentials + PORT for local development |
| `.env.example` | **NEW** | Committed template so other devs know which vars are required |
| `prisma/schema.prisma` | **NEW** | Minimal Prisma schema — provider only, no entity models yet |
| `prisma.config.ts` | **NEW** | **Prisma 7 requirement** — moves `DATABASE_URL` out of schema into a typed TS config file |
| `src/config/configuration.ts` | **NEW** | Typed config factory; maps `process.env` to a structured object |
| `src/config/env.validation.ts` | **NEW** | Boot-time env validation via `class-validator`; app refuses to start with a missing/invalid `DATABASE_URL` or `PORT` |
| `src/database/prisma.service.ts` | **NEW** | `PrismaService` with `@prisma/adapter-pg` driver adapter; `$connect()` on init, `$disconnect()` on destroy |
| `src/database/database.module.ts` | **NEW** | `@Global()` module — `PrismaService` available everywhere without re-importing |
| `src/app.module.ts` | **MODIFIED** | Added `ConfigModule` (global, validated) and `DatabaseModule` |
| `src/main.ts` | **MODIFIED** | Added `app.enableShutdownHooks()` for graceful SIGINT/SIGTERM disconnect |

### New Dependencies

| Package | Role |
|---|---|
| `@nestjs/config` | `.env` loading, `ConfigModule`, typed `ConfigService` |
| `prisma` | CLI — `migrate dev`, `db pull`, `generate` |
| `@prisma/client` | Generated runtime client |
| `@prisma/adapter-pg` | **Prisma 7** driver adapter for PostgreSQL |
| `pg` | Node.js PostgreSQL driver (used by the adapter) |
| `dotenv` | Loads `.env` for Prisma CLI commands |
| `@types/pg` | TypeScript types for `pg` |

---

## Prisma 7 Breaking Change Encountered and Resolved

The installed `prisma` version was **7.8.0**, which introduced two mandatory breaking changes from v5/v6:

1. **`url` removed from `schema.prisma` datasource block** → must now live in `prisma.config.ts` via `defineConfig({ datasource: { url } })`
2. **Driver adapter required** → `PrismaClient` no longer manages its own connection pool. `@prisma/adapter-pg` wraps `node-postgres` and is passed to `new PrismaClient({ adapter })`.

Both were handled. The `prisma.config.ts` file also imports `dotenv/config` first so that Prisma CLI commands (`migrate dev`, `db pull`) pick up the `.env` file automatically.

---

## Verified Startup Log

```
[NestFactory] Starting Nest application...
[InstanceLoader] DatabaseModule dependencies initialized +15ms
[InstanceLoader] ConfigHostModule dependencies initialized +1ms
[InstanceLoader] AppModule dependencies initialized +0ms
[InstanceLoader] ConfigModule dependencies initialized +0ms
[RoutesResolver] AppController {/}: +5ms
[RouterExplorer] Mapped {/, GET} route +6ms
[PrismaService] Database connection established.        ← live DB handshake confirmed
[NestApplication] Nest application successfully started +1ms
```

**0 errors. 0 TypeScript compile errors. Live connection confirmed.**

---

## How to Run

```bash
cd backend
npm run start:dev
```

---

## Next Step (Phase 1)

When entity models are added:
1. Enable extensions in `schema.prisma`:
   ```prisma
   generator client {
     provider        = "prisma-client-js"
     previewFeatures = ["postgresqlExtensions"]
   }
   datasource db {
     provider   = "postgresql"
     extensions = [postgis, vector]
   }
   ```
2. Run `npx prisma migrate dev --name init` to create the first migration.
3. Use `Unsupported("vector(512)")` and `Unsupported("geography(Point,4326)")` for pgvector/PostGIS columns.
