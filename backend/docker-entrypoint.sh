#!/bin/sh
set -e

echo "⏳ Running database migrations..."
npx prisma migrate deploy

# Check if the user table is empty (idempotent seed guard)
echo "🔍 Checking if database needs seeding..."
USER_COUNT=$(node -e "
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.query('SELECT COUNT(*) FROM \"user\"')
  .then(r => { console.log(r.rows[0].count); pool.end(); })
  .catch(() => { console.log('0'); pool.end(); });
")

if [ "${USER_COUNT:-0}" = "0" ]; then
  echo "🌱 Database is empty — seeding initial demo data..."
  npx tsx prisma/seed.ts
  echo "✅ Seed complete. Default password for all accounts: SeedPass@2025"
else
  echo "ℹ️  Database already has ${USER_COUNT} users — skipping seed."
fi

echo "🚀 Starting NestJS Application (port 3001)..."
exec node dist/main.js
