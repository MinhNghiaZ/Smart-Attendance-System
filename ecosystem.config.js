/**
 * Smart Attendance System — PM2 Process Manager Configuration
 *
 * Dùng khi triển khai trên máy chủ Linux KHÔNG dùng Docker (Bare-metal / VPS thuần).
 * Cách chạy:
 *   1. Cài đặt PM2: npm install -g pm2
 *   2. Chạy toàn bộ 3 dịch vụ: pm2 start ecosystem.config.js
 *   3. Tự động chạy lại khi khởi động máy chủ: pm2 startup && pm2 save
 */

module.exports = {
  apps: [
    // ── 1. AI Service (FastAPI) ─────────────────────────────────────────────
    {
      name: 'attendance-ai',
      cwd: './ai-service',
      // Đường dẫn uvicorn trong virtual environment (Linux: .venv/bin/uvicorn, Win: .venv/Scripts/uvicorn)
      script: process.platform === 'win32' ? '.venv/Scripts/uvicorn.exe' : '.venv/bin/uvicorn',
      args: 'main:app --env-file .env --host 127.0.0.1 --port 8000',
      interpreter: 'none',
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      env: {
        FAS_ENABLED: 'true',
        SIMILARITY_THRESHOLD: '0.65',
      },
    },

    // ── 2. Backend (NestJS 11) ──────────────────────────────────────────────
    {
      name: 'attendance-backend',
      cwd: './backend',
      script: 'dist/main.js',
      autorestart: true,
      max_restarts: 10,
      restart_delay: 2000,
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
    },

    // ── 3. Frontend (Next.js 16) ───────────────────────────────────────────
    {
      name: 'attendance-frontend',
      cwd: './frontend',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000',
      autorestart: true,
      max_restarts: 10,
      restart_delay: 2000,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
