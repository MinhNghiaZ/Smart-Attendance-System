// prisma.config.ts — Required by Prisma 7.
// In Prisma 7, the database connection URL is no longer read from the datasource
// block in schema.prisma. It must be provided here via defineConfig().
//
// dotenv/config is imported first so that process.env is populated from .env
// before Prisma CLI commands (migrate dev, db pull, etc.) read the URL.
//
// seed: Prisma 7 requires seed configuration here (package.json "prisma" block
// is deprecated). tsx is used instead of ts-node because it handles the
// module:nodenext / CJS interop transparently with no extra tsconfig override.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL!,
  },
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
});
