# ── Stage 1: Build ────────────────────────────────────────────────────────────
# node:22-bookworm-slim uses glibc (required for bcrypt native addon & Prisma OpenSSL)
FROM node:22-bookworm-slim AS builder
WORKDIR /app

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Install ALL deps (including devDependencies — tsx is needed for prisma seed)
COPY package*.json ./
RUN npm ci

# Copy Prisma config and generate the client before building TypeScript
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npx prisma generate

# Copy remaining source and compile TypeScript → dist/
COPY . .
RUN npm run build

# ── Stage 2: Runner ───────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Copy the full node_modules (keep devDependencies — tsx is required to run seed.ts)
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/package.json ./package.json

# Copy i18n locale files (nestjs-i18n reads these at runtime from disk)
COPY --from=builder /app/src/i18n ./src/i18n

# Copy generated Prisma Client (required by prisma/seed.ts at runtime)
COPY --from=builder /app/src/generated ./src/generated

# Copy entrypoint script (strip Windows CRLF if present)
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN sed -i 's/\r$//' ./docker-entrypoint.sh && chmod +x ./docker-entrypoint.sh

EXPOSE 3001
ENTRYPOINT ["./docker-entrypoint.sh"]
