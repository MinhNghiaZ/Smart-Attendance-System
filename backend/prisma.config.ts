// prisma.config.ts — Required by Prisma 7.
// In Prisma 7, the database connection URL is no longer read from the datasource
// block in schema.prisma. It must be provided here via defineConfig().
//
// dotenv/config is imported first so that process.env is populated from .env
// before Prisma CLI commands (migrate dev, db pull, etc.) read the URL.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL!,
  },
  migrations: {
    path: 'prisma/migrations',
  },
});
