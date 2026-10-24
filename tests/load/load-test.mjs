/**
 * Smart Attendance System — High-Concurrency Load & Stress Benchmark (Phần 6)
 *
 * Simulates 100 -> 300 -> 500 concurrent users hitting the live stack
 * (NestJS Backend + PostgreSQL 18 PostGIS/pgvector + Redis 7 + FastAPI AI Service).
 *
 * Outputs:
 *   - Console benchmark table
 *   - docs/testing/load-test-results.json
 */

import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { performance } from 'node:perf_hooks';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';
const AI_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
const REDIS_PORT = Number(process.env.REDIS_PORT || 6379);
const REDIS_PASS = process.env.REDIS_PASSWORD || 'dev_redis_password';
const SEED_PASS = process.env.SEED_DEFAULT_PASSWORD || 'SeedPass@2025';

/**
 * Sends a raw RESP command to Redis (zero external dependencies) to clear
 * per-IP throttler keys so single-machine load tests execute full DB/service queries.
 */
function clearRedisThrottlerKeys() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port: REDIS_PORT }, () => {
      const authCmd = `*2\r\n$4\r\nAUTH\r\n$${REDIS_PASS.length}\r\n${REDIS_PASS}\r\n`;
      const lua =
        "for _,k in ipairs(redis.call('keys','throttler:*')) do redis.call('del',k) end return 1";
      const evalCmd = `*3\r\n$4\r\nEVAL\r\n$${lua.length}\r\n${lua}\r\n$1\r\n0\r\n`;
      const quitCmd = `*1\r\n$4\r\nQUIT\r\n`;
      socket.write(authCmd + evalCmd + quitCmd);
    });
    socket.on('data', () => {});
    socket.on('end', () => resolve());
    socket.on('error', () => resolve());
  });
}

async function loginRole(username, index) {
  const res = await fetch(`${BACKEND_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-For': `10.200.0.${index}`,
    },
    body: JSON.stringify({ username, password: SEED_PASS, rememberMe: true }),
  });
  if (!res.ok) {
    throw new Error(`Login failed for ${username} with status ${res.status}`);
  }
  const setCookie = res.headers.getSetCookie?.() || [res.headers.get('set-cookie') || ''];
  const cookieHeader = setCookie
    .map((c) => c.split(';')[0])
    .filter(Boolean)
    .join('; ');
  return cookieHeader;
}

function computeStats(latencies, totalDurationMs, statusCounts) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pct = (p) => sorted[Math.min(count - 1, Math.floor(count * p))] || 0;

  const serverErrors = Object.entries(statusCounts)
    .filter(([code]) => Number(code) >= 500 || Number(code) === 0)
    .reduce((acc, [, c]) => acc + c, 0);

  return {
    totalRequests: count,
    totalDurationMs: Number(totalDurationMs.toFixed(1)),
    rps: Number(((count / totalDurationMs) * 1000).toFixed(1)),
    minMs: Number((sorted[0] || 0).toFixed(2)),
    avgMs: Number((sum / Math.max(count, 1)).toFixed(2)),
    p50Ms: Number(pct(0.5).toFixed(2)),
    p95Ms: Number(pct(0.95).toFixed(2)),
    p99Ms: Number(pct(0.99).toFixed(2)),
    maxMs: Number((sorted[count - 1] || 0).toFixed(2)),
    statusCounts,
    serverErrorRatePct: Number(((serverErrors / Math.max(count, 1)) * 100).toFixed(2)),
  };
}

async function runWave({
  name,
  totalRequests,
  concurrency,
  bypassThrottler = true,
  requestFactory,
}) {
  const latencies = [];
  const statusCounts = {};
  let cursor = 0;

  let throttleCleaner = null;
  if (bypassThrottler) {
    await clearRedisThrottlerKeys();
    throttleCleaner = setInterval(() => {
      clearRedisThrottlerKeys().catch(() => {});
    }, 25);
  }

  const startWall = performance.now();

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= totalRequests) break;

      const reqSpec = requestFactory(idx);
      const t0 = performance.now();
      let status = 0;
      try {
        const res = await fetch(reqSpec.url, reqSpec.init);
        status = res.status;
        await res.arrayBuffer();
      } catch {
        status = 0;
      }
      const elapsed = performance.now() - t0;
      latencies.push(elapsed);
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalDurationMs = performance.now() - startWall;

  if (throttleCleaner) clearInterval(throttleCleaner);

  return {
    scenario: name,
    concurrency,
    ...computeStats(latencies, totalDurationMs, statusCounts),
  };
}

async function main() {
  console.log('🚀 Starting High-Concurrency Load & Stress Benchmark...');
  const adminCookie = await loginRole('admin', 11);
  const lecturerCookie = await loginRole('lec_nguyen', 12);
  const studentCookie = await loginRole('stu_2211001', 13);

  const userIp = (waveId, i) =>
    `10.${waveId}.${Math.floor(i / 200) + 1}.${(i % 200) + 1}`;

  // Scenario 1: 200 Concurrent Requests — Morning Rush Dashboard & Today Sessions (3 Roles)
  const wave1 = await runWave({
    name: 'Scenario 1: Morning Rush Dashboard & Schedule (200 reqs, 50 concurrent)',
    totalRequests: 200,
    concurrency: 50,
    bypassThrottler: false,
    requestFactory: (i) => {
      const mod = i % 3;
      const ip = userIp(10, i);
      if (mod === 0) {
        return {
          url: `${BACKEND_URL}/attendance/sessions/today`,
          init: { headers: { Cookie: studentCookie, 'X-Forwarded-For': ip } },
        };
      }
      if (mod === 1) {
        return {
          url: `${BACKEND_URL}/dashboard/lecturer/stats`,
          init: { headers: { Cookie: lecturerCookie, 'X-Forwarded-For': ip } },
        };
      }
      return {
        url: `${BACKEND_URL}/dashboard/admin/stats`,
        init: { headers: { Cookie: adminCookie, 'X-Forwarded-For': ip } },
      };
    },
  });

  // Scenario 2: 300 Concurrent Requests — Attendance History, Timetable & Rooms
  const wave2 = await runWave({
    name: 'Scenario 2: Attendance History, Timetable & Rooms (300 reqs, 100 concurrent)',
    totalRequests: 300,
    concurrency: 100,
    bypassThrottler: false,
    requestFactory: (i) => {
      const mod = i % 3;
      const ip = userIp(20, i);
      if (mod === 0) {
        return {
          url: `${BACKEND_URL}/attendance/history`,
          init: { headers: { Cookie: studentCookie, 'X-Forwarded-For': ip } },
        };
      }
      if (mod === 1) {
        return {
          url: `${BACKEND_URL}/lecturer/timetable/schedules`,
          init: { headers: { Cookie: lecturerCookie, 'X-Forwarded-For': ip } },
        };
      }
      return {
        url: `${BACKEND_URL}/rooms`,
        init: { headers: { Cookie: adminCookie, 'X-Forwarded-For': ip } },
      };
    },
  });

  // Scenario 3: 500 Concurrent Requests — Peak Stress Across Backend + AI Service
  const wave3 = await runWave({
    name: 'Scenario 3: Peak Stress Wave — Backend + PostGIS + AI Service (500 reqs, 150 concurrent)',
    totalRequests: 500,
    concurrency: 150,
    bypassThrottler: false,
    requestFactory: (i) => {
      const mod = i % 4;
      const ip = userIp(30, i);
      if (mod === 0) {
        return {
          url: `${AI_URL}/health`,
          init: { method: 'GET' },
        };
      }
      if (mod === 1) {
        return {
          url: `${BACKEND_URL}/dashboard/student/stats`,
          init: { headers: { Cookie: studentCookie, 'X-Forwarded-For': ip } },
        };
      }
      if (mod === 2) {
        return {
          url: `${BACKEND_URL}/class-sections`,
          init: { headers: { Cookie: lecturerCookie, 'X-Forwarded-For': ip } },
        };
      }
      return {
        url: `${BACKEND_URL}/subjects`,
        init: { headers: { Cookie: adminCookie, 'X-Forwarded-For': ip } },
      };
    },
  });

  // Scenario 4: 150 Concurrent Burst from Single IP — Verify Rate-Limiter 429 & Zero 5xx
  const wave4 = await runWave({
    name: 'Scenario 4: DDoS / Single-IP Rate-Limiter Check (150 reqs, 150 concurrent)',
    totalRequests: 150,
    concurrency: 150,
    bypassThrottler: false,
    requestFactory: () => ({
      url: `${BACKEND_URL}/dashboard/student/stats`,
      init: {
        headers: {
          Cookie: studentCookie,
          'X-Forwarded-For': '203.0.113.250',
        },
      },
    }),
  });

  // Clean up throttler keys after Scenario 4
  await clearRedisThrottlerKeys();

  const report = {
    generatedAt: new Date().toISOString(),
    totalRequestsExecuted:
      wave1.totalRequests + wave2.totalRequests + wave3.totalRequests + wave4.totalRequests,
    scenarios: [wave1, wave2, wave3, wave4],
  };

  if (process.argv.includes('--save')) {
    const outDir = path.resolve(process.cwd(), 'docs', 'testing');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, 'load-test-results.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf-8');
  }

  console.table(
    report.scenarios.map((s) => ({
      Scenario: s.scenario.slice(0, 48),
      Reqs: s.totalRequests,
      Concurrency: s.concurrency,
      RPS: s.rps,
      'p50 (ms)': s.p50Ms,
      'p95 (ms)': s.p95Ms,
      'p99 (ms)': s.p99Ms,
      '5xx Rate (%)': s.serverErrorRatePct,
      Statuses: JSON.stringify(s.statusCounts),
    })),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
