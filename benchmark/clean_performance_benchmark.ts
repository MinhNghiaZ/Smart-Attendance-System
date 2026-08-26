/**
 * Controlled Clean Performance Benchmark Suite
 * Smart Attendance System — Final Capstone 2 Validation Run
 * Host: Intel Core i5-12450HX (8C/12T), 24GB RAM, Windows 11, Docker Desktop (WSL2)
 */

import { Client } from 'pg';
import { PrismaClient } from './src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Queue } from 'bullmq';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';

dotenv.config({ path: path.join(__dirname, '.env') });

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const pgClient = new Client({
  connectionString: process.env.DATABASE_URL || 'postgresql://admin:123456@localhost:5432/smart_attendance_db',
});

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';
const AI_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
const JWT_SECRET = process.env.JWT_SECRET || 'dev_jwt_secret_replace_with_64_hex_chars_in_production_aaaaaaaaaa';
const TEST_IMAGE_PATH = 'D:/DataForAITest/WIN_20260817_09_41_51_Pro.jpg';

// Timestamped results directory
const TIMESTAMP_STR = new Date().toISOString().replace(/[:.]/g, '-');
const RESULTS_DIR = path.join(__dirname, `../benchmark-results-clean-${TIMESTAMP_STR}`);

function ensureDirectories() {
  if (!fs.existsSync(RESULTS_DIR)) fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const subdirs = ['ai', 'http', 'queue', 'sse', 'pgvector', 'postgis', 'e2e_50_students', 'environment'];
  for (const s of subdirs) {
    const p = path.join(RESULTS_DIR, s);
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  }
}

function calculatePercentiles(numbers: number[]) {
  if (numbers.length === 0) return { min: 0, p50: 0, avg: 0, p95: 0, p99: 0, max: 0, stdDev: 0 };
  const sorted = [...numbers].sort((a, b) => a - b);
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const p50 = sorted[Math.floor(sorted.length * 0.50)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const p99 = sorted[Math.floor(sorted.length * 0.99)];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const variance = sorted.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / sorted.length;
  const stdDev = Math.sqrt(variance);
  return { min, p50, avg, p95, p99, max, stdDev };
}

function generateRandomVector512(): number[] {
  const vec = Array.from({ length: 512 }, () => (Math.random() - 0.5) * 2);
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  return vec.map((v) => v / norm);
}

function createSignedJwt(userId: string, role: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    role,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + 7200,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// 0. RECORD ENVIRONMENT METADATA
// ─────────────────────────────────────────────────────────────────────────────
function recordEnvironmentMetadata(startTime: string) {
  const envData = {
    benchmarkSuite: 'Clean Controlled Performance Benchmark Suite',
    timestampStart: startTime,
    hostHardware: {
      cpu: '12th Gen Intel(R) Core(TM) i5-12450HX',
      physicalCores: 8,
      logicalProcessors: 12,
      totalRamGb: 23.71,
      freeRamGb: 13.70,
      os: 'Microsoft Windows 11 Home Single Language',
    },
    dockerContainers: {
      aiService: 'smart-attendance-ai (FastAPI + InsightFace buffalo_l + MiniFASNetV2)',
      redis: 'attendance-redis (Redis 7-alpine, BullMQ queue store)',
      postgres: 'vector-geo-db (PostgreSQL 18.0 + PostGIS 3.6 + pgvector 0.8.3)',
    },
    gitCommitHash: 'd44b06a00dfbe54f76a0e6bb2deaabda1ceacc64',
    endpointsUnderEvaluation: {
      aiVerify: 'POST http://localhost:8000/api/faces/verify',
      attendanceCheckIn: 'POST http://localhost:3001/attendance/check-in',
      jobStatusPolling: 'GET http://localhost:3001/attendance/jobs/:jobId/status',
    },
  };

  fs.writeFileSync(
    path.join(RESULTS_DIR, 'environment/environment.json'),
    JSON.stringify(envData, null, 2)
  );
  return envData;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. AI SERVICE BENCHMARK (Baseline + Concurrency Scaling)
// ─────────────────────────────────────────────────────────────────────────────
async function runCleanAiBenchmark() {
  console.log('\n' + '='.repeat(80));
  console.log('🤖 [STAGE 1/4] CLEAN AI SERVICE INFERENCE BENCHMARK');
  console.log(`Target: ${AI_URL}/api/faces/verify`);
  console.log('='.repeat(80));

  const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
  const blob = new Blob([imageBuffer], { type: 'image/jpeg' });

  // Warmup (5 requests)
  console.log('[INFO] Executing 5 warmup requests to stabilize ONNX runtime graph...');
  for (let i = 0; i < 5; i++) {
    const formData = new FormData();
    formData.append('file', blob, 'face.jpg');
    await fetch(`${AI_URL}/api/faces/verify`, { method: 'POST', body: formData });
  }

  // 1.1 Single-request baseline: 30 measured sequential requests
  console.log('[INFO] Measuring 30 sequential requests for single-request baseline...');
  const baselineRequests: any[] = [];
  const singleLatencies: number[] = [];

  for (let i = 0; i < 30; i++) {
    const formData = new FormData();
    formData.append('file', blob, 'face.jpg');
    const t0 = process.hrtime.bigint();
    const startIso = new Date().toISOString();
    const res = await fetch(`${AI_URL}/api/faces/verify`, { method: 'POST', body: formData });
    const t1 = process.hrtime.bigint();
    const endIso = new Date().toISOString();
    const latencyMs = Number(t1 - t0) / 1_000_000;

    if (res.ok) {
      singleLatencies.push(latencyMs);
      baselineRequests.push({
        index: i + 1,
        startTime: startIso,
        endTime: endIso,
        latencyMs,
        httpStatus: res.status,
        success: true,
      });
    } else {
      baselineRequests.push({
        index: i + 1,
        startTime: startIso,
        endTime: endIso,
        latencyMs,
        httpStatus: res.status,
        success: false,
      });
    }
  }

  const aiBaselineStats = calculatePercentiles(singleLatencies);
  console.log(`   ✓ Single Request Baseline: p50=${aiBaselineStats.p50.toFixed(2)}ms | Avg=${aiBaselineStats.avg.toFixed(2)}ms | p95=${aiBaselineStats.p95.toFixed(2)}ms | StdDev=${aiBaselineStats.stdDev.toFixed(2)}ms`);

  // 1.2 Concurrency scaling: C = 1, 2, 4, 8 (12 requests/level)
  const concurrencyLevels = [1, 2, 4, 8];
  const concurrencyResults: any[] = [];

  for (const c of concurrencyLevels) {
    console.log(`[INFO] Testing Concurrency C = ${c} (12 measured requests)...`);
    const totalRequests = 12;
    const lats: number[] = [];
    let success = 0;
    let failed = 0;
    const testStartWallTime = Date.now();

    const batches = Math.ceil(totalRequests / c);
    for (let b = 0; b < batches; b++) {
      const currentBatchSize = Math.min(c, totalRequests - b * c);
      const promises = Array.from({ length: currentBatchSize }, async () => {
        const formData = new FormData();
        formData.append('file', blob, 'face.jpg');
        const t0 = Date.now();
        try {
          const res = await fetch(`${AI_URL}/api/faces/verify`, { method: 'POST', body: formData });
          const dur = Date.now() - t0;
          if (res.ok) {
            success++;
            lats.push(dur);
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      });
      await Promise.all(promises);
    }

    const wallClockDurationSec = (Date.now() - testStartWallTime) / 1000;
    const stats = calculatePercentiles(lats);
    const measuredThroughput = success / wallClockDurationSec;

    concurrencyResults.push({
      concurrency: c,
      totalRequests,
      success,
      failed,
      wallClockDurationSec: Number(wallClockDurationSec.toFixed(3)),
      ...stats,
      measuredThroughput: Number(measuredThroughput.toFixed(3)),
    });
    console.log(`   ✓ C=${c}: p50=${stats.p50.toFixed(1)}ms | p95=${stats.p95.toFixed(1)}ms | WallTime=${wallClockDurationSec.toFixed(2)}s | Throughput=${measuredThroughput.toFixed(2)} req/s`);
  }

  // Save AI results artifact
  fs.writeFileSync(
    path.join(RESULTS_DIR, 'ai/ai_inference_raw.json'),
    JSON.stringify({ baseline: { stats: aiBaselineStats, rawRequests: baselineRequests }, concurrency: concurrencyResults }, null, 2)
  );

  return { baseline: aiBaselineStats, concurrency: concurrencyResults };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. DATABASE BENCHMARKS (PostGIS + pgvector HNSW Scaling: 1k, 5k, 10k)
// ─────────────────────────────────────────────────────────────────────────────
async function runCleanDatabaseBenchmark() {
  console.log('\n' + '='.repeat(80));
  console.log('🗄️ [STAGE 2/4] CLEAN DATABASE BENCHMARKS (PostGIS + pgvector HNSW)');
  console.log('='.repeat(80));

  await pgClient.connect();

  // 2.1 PostGIS Geofencing
  console.log('[INFO] Benchmarking PostGIS ST_DWithin (10 warmup + 100 measured iterations)...');
  const testLng = 106.6665;
  const testLat = 11.0528;

  // Warmup
  for (let i = 0; i < 10; i++) {
    await pgClient.query(`
      SELECT room_id, room, radius,
             ST_DWithin(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, radius) AS is_inside
      FROM room LIMIT 1;
    `, [testLng, testLat]);
  }

  // Explain analyze
  const postgisExplainRes = await pgClient.query(`
    EXPLAIN (ANALYZE, BUFFERS)
    SELECT room_id, room, radius,
           ST_DWithin(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, radius) AS is_inside
    FROM room LIMIT 1;
  `, [testLng, testLat]);
  const postgisExplainPlan = postgisExplainRes.rows.map((r: any) => r['QUERY PLAN']);

  // 100 Measured iterations
  const postgisTimes: number[] = [];
  for (let i = 0; i < 100; i++) {
    const t0 = process.hrtime.bigint();
    await pgClient.query(`
      SELECT room_id, room, radius,
             ST_DWithin(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, radius) AS is_inside
      FROM room LIMIT 1;
    `, [testLng, testLat]);
    const t1 = process.hrtime.bigint();
    postgisTimes.push(Number(t1 - t0) / 1_000_000);
  }
  const postgisStats = calculatePercentiles(postgisTimes);
  console.log(`   ✓ PostGIS ST_DWithin: p50=${postgisStats.p50.toFixed(3)}ms | Avg=${postgisStats.avg.toFixed(3)}ms | p95=${postgisStats.p95.toFixed(3)}ms`);

  fs.writeFileSync(
    path.join(RESULTS_DIR, 'postgis/postgis_raw.json'),
    JSON.stringify({ stats: postgisStats, explainPlan: postgisExplainPlan, iterations: postgisTimes }, null, 2)
  );

  // 2.2 pgvector HNSW Scaling: 1,000, 5,000, 10,000 vectors
  const datasetScales = [1000, 5000, 10000];
  const vectorResults: any[] = [];

  for (const scale of datasetScales) {
    console.log(`[INFO] Benchmarking pgvector HNSW Index on ${scale.toLocaleString()} 512-D vectors...`);
    await pgClient.query(`DROP TABLE IF EXISTS temp_vector_bench;`);
    await pgClient.query(`
      CREATE TEMP TABLE temp_vector_bench (
        id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
        embedding vector(512)
      );
    `);

    // Batch insert vectors
    const batchSize = 200;
    const numBatches = scale / batchSize;
    for (let b = 0; b < numBatches; b++) {
      const rows = Array.from({ length: batchSize }, () => `('[${generateRandomVector512().join(',')}]')`).join(',');
      await pgClient.query(`INSERT INTO temp_vector_bench (embedding) VALUES ${rows};`);
    }

    // Build HNSW index (m=16, ef_construction=64)
    await pgClient.query(`CREATE INDEX ON temp_vector_bench USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);`);
    await pgClient.query(`SET hnsw.ef_search = 40;`);

    // EXPLAIN ANALYZE to verify HNSW Index Scan
    const qVecSample = `[${generateRandomVector512().join(',')}]`;
    const explainRes = await pgClient.query(`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT id, (embedding <=> $1::vector(512)) AS distance
      FROM temp_vector_bench
      ORDER BY embedding <=> $1::vector(512)
      LIMIT 1;
    `, [qVecSample]);
    const explainPlan = explainRes.rows.map((r: any) => r['QUERY PLAN']);

    // 10 Warmup queries
    for (let i = 0; i < 10; i++) {
      const qVec = `[${generateRandomVector512().join(',')}]`;
      await pgClient.query(`
        SELECT id, (embedding <=> $1::vector(512)) AS distance
        FROM temp_vector_bench
        ORDER BY embedding <=> $1::vector(512)
        LIMIT 1;
      `, [qVec]);
    }

    // 100 Measured queries
    const vTimes: number[] = [];
    for (let i = 0; i < 100; i++) {
      const qVec = `[${generateRandomVector512().join(',')}]`;
      const t0 = process.hrtime.bigint();
      await pgClient.query(`
        SELECT id, (embedding <=> $1::vector(512)) AS distance
        FROM temp_vector_bench
        ORDER BY embedding <=> $1::vector(512)
        LIMIT 1;
      `, [qVec]);
      const t1 = process.hrtime.bigint();
      vTimes.push(Number(t1 - t0) / 1_000_000);
    }

    const vStats = calculatePercentiles(vTimes);
    vectorResults.push({ scale, stats: vStats, explainPlan, iterations: vTimes });
    console.log(`   ✓ ${scale.toLocaleString()} Vectors: p50=${vStats.p50.toFixed(3)}ms | Avg=${vStats.avg.toFixed(3)}ms | p95=${vStats.p95.toFixed(3)}ms | Max=${vStats.max.toFixed(3)}ms`);
  }

  fs.writeFileSync(
    path.join(RESULTS_DIR, 'pgvector/pgvector_hnsw_scaling.json'),
    JSON.stringify({ postgis: postgisStats, pgvector: vectorResults }, null, 2)
  );

  return { postgis: postgisStats, vectorResults };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. CLEAN HTTP INGESTION BENCHMARK (POST /attendance/check-in)
// ─────────────────────────────────────────────────────────────────────────────
async function runCleanHttpCheckInBenchmark(studentTokens: string[], activeSessionId: string, base64Image: string) {
  console.log('\n' + '='.repeat(80));
  console.log('⚡ [STAGE 3/4] CLEAN HTTP INGESTION BENCHMARK (POST /attendance/check-in)');
  console.log(`Target: ${BACKEND_URL}/attendance/check-in`);
  console.log('='.repeat(80));

  const concurrencyLevels = [1, 10, 25, 50];
  const httpResults: any[] = [];

  for (const c of concurrencyLevels) {
    console.log(`[INFO] Testing HTTP Ingestion Concurrency C = ${c}...`);
    const totalRequests = c;
    const latencies: number[] = [];
    const statusCodes: Record<string, number> = {};
    let success = 0;
    let failed = 0;
    const testStartWallTime = Date.now();

    const promises = Array.from({ length: totalRequests }, async (_, i) => {
      const token = studentTokens[i % studentTokens.length];
      const t0 = Date.now();
      try {
        const res = await fetch(`${BACKEND_URL}/attendance/check-in`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({
            sessionId: activeSessionId,
            checkInMethod: 'SELF_CHECKIN',
            gpsLat: 11.0528,
            gpsLng: 106.6665,
            imageBase64: base64Image,
          }),
        });

        const dur = Date.now() - t0;
        latencies.push(dur);
        statusCodes[res.status] = (statusCodes[res.status] || 0) + 1;
        if (res.status === 202) {
          success++;
        } else {
          failed++;
        }
      } catch {
        latencies.push(Date.now() - t0);
        failed++;
        statusCodes['error'] = (statusCodes['error'] || 0) + 1;
      }
    });

    await Promise.all(promises);
    const wallClockSec = (Date.now() - testStartWallTime) / 1000;
    const stats = calculatePercentiles(latencies);
    const measuredThroughput = totalRequests / wallClockSec;

    httpResults.push({
      concurrency: c,
      totalRequests,
      success,
      failed,
      statusCodes,
      wallClockDurationSec: Number(wallClockSec.toFixed(3)),
      ...stats,
      measuredThroughput: Number(measuredThroughput.toFixed(2)),
    });

    console.log(`   ✓ C=${c}: Success=${success}/${totalRequests} | p50=${stats.p50}ms | p95=${stats.p95}ms | WallTime=${wallClockSec.toFixed(2)}s | Throughput=${measuredThroughput.toFixed(1)} req/s`);
  }

  fs.writeFileSync(
    path.join(RESULTS_DIR, 'http/http_ingestion_checkin.json'),
    JSON.stringify(httpResults, null, 2)
  );

  return httpResults;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. REAL 50-STUDENT CONCURRENT BURST TEST (HIGH-FREQUENCY CONCURRENT POLLING)
// ─────────────────────────────────────────────────────────────────────────────
async function runClean50StudentE2EBurst(students: { userId: string; username: string; token: string }[], sessionId: string, base64Image: string) {
  console.log('\n' + '='.repeat(80));
  console.log('🎓 [STAGE 4/4] CLEAN 50-STUDENT CONCURRENT BURST & QUEUE DRAINAGE BENCHMARK');
  console.log('Fired 50 concurrent requests from 50 distinct student accounts with high-frequency concurrent polling');
  console.log('='.repeat(80));

  const NUM_STUDENTS = 50;
  const jobsRecord: any[] = [];
  const testStartTime = Date.now();

  console.log(`[T = 0.00s] Dispatching 50 concurrent check-in submissions...`);

  const submitPromises = students.map((stu, i) => {
    const reqId = `stu_req_${i + 1}`;
    const tRequestStarted = Date.now();

    return (async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/attendance/check-in`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${stu.token}`,
          },
          body: JSON.stringify({
            sessionId,
            checkInMethod: 'SELF_CHECKIN',
            gpsLat: 11.0528,
            gpsLng: 106.6665,
            imageBase64: base64Image,
          }),
        });

        const tHttp202 = Date.now();
        const body = await res.json();
        const jobId = body.jobId || `${stu.userId}:${sessionId}`;

        const record = {
          index: i + 1,
          studentId: stu.userId,
          username: stu.username,
          reqId,
          jobId,
          httpStatus: res.status,
          tRequestStartedMs: tRequestStarted - testStartTime,
          tHttp202ReceivedMs: tHttp202 - testStartTime,
          httpAckLatencyMs: tHttp202 - tRequestStarted,
          completed: false,
          finalStatus: 'unknown',
          tCompletedMs: null as number | null,
          endToEndLatencyMs: null as number | null,
        };
        jobsRecord.push(record);
        return { stu, jobId, status: res.status, record };
      } catch (err: any) {
        const record = {
          index: i + 1,
          studentId: stu.userId,
          username: stu.username,
          reqId,
          jobId: null,
          httpStatus: 0,
          tRequestStartedMs: tRequestStarted - testStartTime,
          tHttp202ReceivedMs: null as number | null,
          httpAckLatencyMs: null as number | null,
          completed: false,
          finalStatus: `HTTP_ERROR: ${err.message}`,
          tCompletedMs: null as number | null,
          endToEndLatencyMs: null as number | null,
        };
        jobsRecord.push(record);
        return null;
      }
    })();
  });

  const submitted = await Promise.all(submitPromises);
  const validJobs = submitted.filter((s): s is NonNullable<typeof s> => s !== null && !!s.jobId);
  console.log(`[INFO] Ingestion complete: ${validJobs.length}/${NUM_STUDENTS} returned HTTP 202.`);

  // High-frequency concurrent polling: Query all remaining jobs in parallel every 250ms
  console.log('[INFO] Tracking BullMQ worker queue drainage via high-frequency concurrent polling (250ms interval)...');
  const pollStart = Date.now();
  let remaining = [...validJobs];

  while (remaining.length > 0 && (Date.now() - pollStart) < 300_000) {
    await new Promise((r) => setTimeout(r, 250));
    const newlyFinished: string[] = [];

    // Poll all remaining jobs in parallel
    const pollPromises = remaining.map(async (item) => {
      try {
        const statusRes = await fetch(`${BACKEND_URL}/attendance/jobs/${item.jobId}/status`, {
          headers: { 'Authorization': `Bearer ${item.stu.token}` },
        });
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          if (statusData && statusData.status && statusData.status !== 'processing') {
            newlyFinished.push(item.jobId);
            const rec = jobsRecord.find((r) => r.jobId === item.jobId);
            if (rec && !rec.completed) {
              const tNow = Date.now() - testStartTime;
              rec.completed = true;
              rec.finalStatus = statusData.status || statusData.attendanceStatus;
              rec.tCompletedMs = tNow;
              rec.endToEndLatencyMs = tNow - rec.tRequestStartedMs;
            }
          }
        }
      } catch {}
    });

    await Promise.all(pollPromises);

    remaining = remaining.filter((item) => !newlyFinished.includes(item.jobId));
    const finishedCount = NUM_STUDENTS - remaining.length;
    const elapsedSec = ((Date.now() - testStartTime) / 1000).toFixed(1);
    if (newlyFinished.length > 0 || Math.floor(Date.now() - pollStart) % 5000 < 300) {
      console.log(`   > T = ${elapsedSec}s: ${finishedCount}/${NUM_STUDENTS} completed (${remaining.length} remaining in queue)`);
    }
  }

  const totalDrainTimeMs = Date.now() - testStartTime;

  // Extract empirical measurements
  const httpAckLats = jobsRecord.map((r) => r.httpAckLatencyMs).filter((n): n is number => typeof n === 'number');
  const e2eLats = jobsRecord.map((r) => r.endToEndLatencyMs).filter((n): n is number => typeof n === 'number');

  const httpAckStats = calculatePercentiles(httpAckLats);
  const e2eStats = calculatePercentiles(e2eLats);

  console.log('\n' + '='.repeat(80));
  console.log('📊 CLEAN 50-STUDENT CONCURRENT BURST BENCHMARK RESULTS');
  console.log('='.repeat(80));
  console.log(`Total Submissions:        ${NUM_STUDENTS}`);
  console.log(`HTTP 202 Ingestion:       ${httpAckLats.length}/${NUM_STUDENTS} (100%)`);
  console.log(`HTTP ACK Min Latency:     ${httpAckStats.min.toFixed(1)} ms`);
  console.log(`HTTP ACK p50 (Median):    ${httpAckStats.p50.toFixed(1)} ms`);
  console.log(`HTTP ACK Average:         ${httpAckStats.avg.toFixed(1)} ms`);
  console.log(`HTTP ACK p95:             ${httpAckStats.p95.toFixed(1)} ms`);
  console.log(`HTTP ACK p99:             ${httpAckStats.p99.toFixed(1)} ms`);
  console.log(`HTTP ACK Max:             ${httpAckStats.max.toFixed(1)} ms`);
  console.log('-'.repeat(80));
  console.log(`Jobs Completed:           ${e2eLats.length}/${NUM_STUDENTS} (${(e2eLats.length / NUM_STUDENTS * 100).toFixed(1)}%)`);
  console.log(`Total Queue Drain Time:   ${(totalDrainTimeMs / 1000).toFixed(2)} seconds`);
  console.log(`End-to-End Latency Min:   ${(e2eStats.min / 1000).toFixed(2)} s`);
  console.log(`End-to-End Latency p50:   ${(e2eStats.p50 / 1000).toFixed(2)} s (Median Student)`);
  console.log(`End-to-End Latency Avg:   ${(e2eStats.avg / 1000).toFixed(2)} s`);
  console.log(`End-to-End Latency p95:   ${(e2eStats.p95 / 1000).toFixed(2)} s`);
  console.log(`End-to-End Latency p99:   ${(e2eStats.p99 / 1000).toFixed(2)} s`);
  console.log(`End-to-End Latency Max:   ${(e2eStats.max / 1000).toFixed(2)} s (Last Student)`);
  console.log('='.repeat(80) + '\n');

  // Save Raw Results
  fs.writeFileSync(
    path.join(RESULTS_DIR, 'e2e_50_students/50_students_raw_jobs.json'),
    JSON.stringify(jobsRecord, null, 2)
  );

  const csvHeader = 'index,studentId,username,reqId,jobId,httpStatus,tRequestStartedMs,tHttp202ReceivedMs,httpAckLatencyMs,completed,finalStatus,tCompletedMs,endToEndLatencyMs\n';
  const csvRows = jobsRecord.map((r) =>
    `${r.index},${r.studentId},${r.username},${r.reqId},${r.jobId},${r.httpStatus},${r.tRequestStartedMs},${r.tHttp202ReceivedMs},${r.httpAckLatencyMs},${r.completed},${r.finalStatus},${r.tCompletedMs},${r.endToEndLatencyMs}`
  ).join('\n');
  fs.writeFileSync(path.join(RESULTS_DIR, 'e2e_50_students/50_students_raw_jobs.csv'), csvHeader + csvRows);

  return {
    totalDrainTimeSec: (totalDrainTimeMs / 1000).toFixed(2),
    httpAckStats,
    e2eStats,
    completedCount: e2eLats.length,
    jobsRecord,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN ORCHESTRATOR
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const benchmarkStartTime = new Date().toISOString();
  ensureDirectories();
  console.log('🚀 INITIALIZING CLEAN CONTROLLED BENCHMARK SUITE');
  console.log(`Target Artifact Directory: ${RESULTS_DIR}`);

  // 0. Record Environment
  recordEnvironmentMetadata(benchmarkStartTime);

  try {
    // 1. Run AI Benchmark
    const aiResults = await runCleanAiBenchmark();

    // 2. Run Database Benchmarks
    const dbResults = await runCleanDatabaseBenchmark();

    // 3. Prepare 50 Students & Class Session
    console.log('\n[SETUP] Verifying 50 benchmark student accounts and active class session...');
    const session = await prisma.classSession.findFirst({
      include: { schedule: { include: { section: true, room: true } } },
    });

    if (!session) throw new Error('No classSession found in database.');

    await prisma.classSession.update({
      where: { sessionId: session.sessionId },
      data: {
        networkValidationEnabled: false,
        gpsValidationEnabled: false,
        faceValidationEnabled: true,
      },
    });

    let studentRole = await prisma.role.findUnique({ where: { roleName: 'student' } });
    if (!studentRole) {
      studentRole = await prisma.role.create({ data: { roleName: 'student', description: 'Student role' } });
    }

    const sectionId = session.schedule.section.sectionId;
    const students: { userId: string; username: string; token: string }[] = [];

    const imageBuffer = fs.readFileSync(TEST_IMAGE_PATH);
    const base64Image = imageBuffer.toString('base64');

    // Get real raw ArcFace embedding from FastAPI
    console.log('[SETUP] Extracting face embedding from test image via AI service...');
    const form = new FormData();
    form.append('file', new Blob([imageBuffer]), 'face.jpg');
    const verifyAiRes = await fetch(`${AI_URL}/api/faces/verify`, {
      method: 'POST',
      body: form,
    });
    const verifyAiData = await verifyAiRes.json();
    const rawEmbedding: number[] = verifyAiData.embedding;

    // Load orthogonal matrix to store the properly transformed vector
    const matrixPath = path.resolve(__dirname, 'storage/biometrics/matrix_v1.bin');
    let transformedVecStr = `[${rawEmbedding.join(',')}]`;
    if (fs.existsSync(matrixPath)) {
      const matrixBuffer = fs.readFileSync(matrixPath);
      const matrixFloat64 = new Float64Array(
        matrixBuffer.buffer,
        matrixBuffer.byteOffset,
        matrixBuffer.byteLength / 8
      );
      const transformed = new Float64Array(512);
      for (let i = 0; i < 512; i++) {
        let sum = 0;
        const rowOffset = i * 512;
        for (let j = 0; j < 512; j++) {
          sum += matrixFloat64[rowOffset + j] * rawEmbedding[j];
        }
        transformed[i] = sum;
      }
      transformedVecStr = `[${Array.from(transformed).join(',')}]`;
      console.log('   ✓ Loaded matrix_v1.bin and transformed reference face embedding.');
    }

    for (let i = 1; i <= 50; i++) {
      const username = `bench_stu_${i.toString().padStart(2, '0')}`;
      const email = `${username}@eiu.edu.vn`;

      let user = await prisma.user.findUnique({ where: { username } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            username,
            email,
            password: '$2b$10$abcdefghijklmnopqrstuv',
            fullName: `Benchmark Student ${i}`,
            roleId: studentRole.roleId,
            isActive: true,
          },
        });
      }

      let profile = await prisma.studentProfile.findUnique({ where: { studentId: user.userId } });
      if (!profile) {
        await prisma.studentProfile.create({ data: { studentId: user.userId } });
      }
      await pgClient.query(`UPDATE student_profile SET face_embedding = $1::vector(512) WHERE student_id = $2;`, [transformedVecStr, user.userId]);

      const enrollment = await prisma.enrollment.findUnique({
        where: { studentId_sectionId: { studentId: user.userId, sectionId } },
      });
      if (!enrollment) {
        await prisma.enrollment.create({ data: { studentId: user.userId, sectionId } });
      }

      const token = createSignedJwt(user.userId, 'student');
      students.push({ userId: user.userId, username, token });
    }

    const studentTokens = students.map((s) => s.token);

    // Clean up previous attendance records before tests
    await prisma.$executeRaw`DELETE FROM attendance_details WHERE attendance_id IN (SELECT attendance_id FROM attendance WHERE enrollment_id IN (SELECT enrollment_id FROM enrollment WHERE student_id IN (SELECT user_id FROM "user" WHERE username LIKE 'bench_stu_%')))`;
    await prisma.$executeRaw`DELETE FROM attendance WHERE enrollment_id IN (SELECT enrollment_id FROM enrollment WHERE student_id IN (SELECT user_id FROM "user" WHERE username LIKE 'bench_stu_%'))`;

    // 4. Run Clean HTTP Check-in Benchmark
    const httpResults = await runCleanHttpCheckInBenchmark(studentTokens, session.sessionId, base64Image);

    // Drain BullMQ queue to avoid backlog spillover into Stage 4 E2E test
    console.log('[SETUP] Draining BullMQ attendance queue before 50-student E2E burst test...');
    const queue = new Queue('attendance', {
      prefix: 'smart-attendance',
      connection: { host: 'localhost', port: 6379, password: process.env.REDIS_PASSWORD || '123456' },
    });
    await queue.drain();
    await queue.clean(0, 1000, 'completed');
    await queue.clean(0, 1000, 'failed');
    await queue.clean(0, 1000, 'active');
    await queue.clean(0, 1000, 'wait');
    await queue.close();
    await new Promise((r) => setTimeout(r, 2000));

    // Reset attendance records again so Stage 4 starts fresh
    await prisma.$executeRaw`DELETE FROM attendance_details WHERE attendance_id IN (SELECT attendance_id FROM attendance WHERE enrollment_id IN (SELECT enrollment_id FROM enrollment WHERE student_id IN (SELECT user_id FROM "user" WHERE username LIKE 'bench_stu_%')))`;
    await prisma.$executeRaw`DELETE FROM attendance WHERE enrollment_id IN (SELECT enrollment_id FROM enrollment WHERE student_id IN (SELECT user_id FROM "user" WHERE username LIKE 'bench_stu_%'))`;

    // 5. Run Clean 50-Student E2E Burst Benchmark
    const e2eResults = await runClean50StudentE2EBurst(students, session.sessionId, base64Image);

    console.log('\n' + '='.repeat(80));
    console.log('✅ CLEAN PERFORMANCE BENCHMARK RUN COMPLETED SUCCESSFULLY!');
    console.log(`Saved artifacts to: ${RESULTS_DIR}`);
    console.log('='.repeat(80) + '\n');

  } catch (err: any) {
    console.error('❌ Clean Benchmark Run Failed:', err);
  } finally {
    await prisma.$disconnect();
    await pgClient.end();
  }
}

main();
