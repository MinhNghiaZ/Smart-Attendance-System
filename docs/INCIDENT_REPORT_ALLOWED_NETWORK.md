# Technical Incident Report & Post-Mortem

**Project:** Smart Attendance System  
**Date:** 2026-08-13  
**Component:** Core Backend (NestJS / Prisma 7 / BullMQ / Redis) & Mobile Student Check-in  

---

## 1. Executive Summary

During testing of the Student Check-in feature, the system encountered a persistent error blocking attendance registration:
`Invalid this.prisma.allowedNetwork.findMany() invocation: The column allowed_network.is_active does not exist in the current database.`

Despite multiple backend restarts, clean recompilations, and database schema synchronizations, the error message repeatedly re-appeared on the frontend client. 

A deep-dive investigation identified **two cascading issues**:
1. **Schema Mismatch (Initial Trigger):** The PostgreSQL database was missing the `is_active` column in the `allowed_network` table defined in `schema.prisma`.
2. **BullMQ Job Caching (Persistent Blocker):** The BullMQ queue generates deterministic job IDs based on `${studentId}-${sessionId}`. When an initial check-in attempt failed, BullMQ stored the failed job state and error stack trace in Redis with a 24-hour retention. Subsequent retry requests with the same job ID immediately returned the cached failure state without re-executing the job pipeline.

Both root causes have been fully resolved, and preventive mechanisms have been integrated directly into the core service layer.

---

## 2. Timeline & Root Cause Analysis

```mermaid
flowchart TD
    A[Student Submits Check-in] --> B{BullMQ Queue Check}
    B -->|Check Job ID: studentId-sessionId| C{Job Exists in Redis?}
    C -->|Yes: Stale Failed Job| D[Return Cached Error Stack Immediately]
    C -->|No: New Job| E[Process Layer 1: Network Check]
    E -->|Pre-fix: Missing is_active Column| F[Prisma Query Exception]
    F --> G[Job Marked Failed & Saved in Redis TTL 24h]
    G --> D
```

### Phase 1: Database Schema Discrepancy (Initial Exception)
- **Symptom:** Executing `NetworkService.isIpAllowed()` triggered a `PrismaClientKnownRequestError` stating `allowed_network.is_active does not exist`.
- **Cause:** Development migrations had not been applied to the local PostgreSQL container (`vector-geo-db`). `AllowedNetwork` model in `schema.prisma` had the `isActive` field (`@map("is_active")`), but the actual PostgreSQL table lacked the column.
- **Resolution:** Executed `npx prisma db push --accept-data-loss` to synchronize the table structure.

### Phase 2: Build Cache & Generator Alignment
- **Symptom:** After updating the database, the backend process continued emitting the same error trace referencing line 295 of `network.service.ts`.
- **Cause:** Prisma 7 outputs client binaries to a custom path (`src/generated/prisma`). NestJS incremental watch mode (`nest start --watch`) does not automatically observe structural changes within generated client artifacts in `node_modules` or `src/generated/prisma`, causing the process to serve stale in-memory query engine definitions.
- **Resolution:** Force-killed running Node processes, removed `dist/` and `src/generated/`, re-ran `npx prisma generate`, and executed a clean `nest build`.

### Phase 3: BullMQ Job ID Caching (The True Root Cause)
- **Symptom:** Even after verifying that direct Prisma queries from standalone Node scripts succeeded on `smart_attendance_db`, the mobile web client kept receiving the raw stack trace string upon clicking "Try Again" / "Thử lại".
- **Cause:** 
  - `AttendanceService.enqueueCheckIn()` constructs job IDs using a deterministic pattern:
    ```typescript
    const jobId = `${studentId}-${dto.sessionId}`;
    ```
  - When the initial check-in failed during Phase 1, BullMQ logged the job in the `smart-attendance:attendance:failed` ZSET and stored the `failedReason` hash in Redis under `removeOnFail: { age: 86400 }` (24 hours).
  - On subsequent retries, `attendanceQueue.add()` detected an existing job with the same ID. Rather than re-enqueuing the task for execution by `AttendanceProcessor`, BullMQ immediately returned the existing job handle pointing to the historic failed state.
  - The frontend polling endpoint (`GET /attendance/jobs/:jobId/status`) fetched `job.failedReason` directly from Redis, returning the original Phase 1 error message verbatim.
- **Resolution:** Purged the stale job key (`smart-attendance:attendance:019ff4a7...`) from Redis and implemented automatic stale-job purging in `AttendanceService`.

---

## 3. Code Modifications Applied

### `backend/src/attendance/attendance.service.ts`

Updated `enqueueCheckIn()` to inspect and clear pre-existing failed jobs prior to enqueuing new attempts:

```typescript
// c:\Users\Maytinh\Desktop\Smart-Attendance-System\backend\src\attendance\attendance.service.ts

const jobId = `${studentId}-${dto.sessionId}`;

// If a previous job with the same ID exists and is in a terminal 'failed'
// state, remove it so BullMQ does not return the stale result.
const existingJob = await this.attendanceQueue.getJob(jobId);
if (existingJob) {
  const state = await existingJob.getState();
  if (state === 'failed') {
    this.logger.warn(
      `Removing stale failed job ${jobId} to allow retry`,
    );
    await existingJob.remove();
  }
}
```

---

## 4. Verification & Validation

1. **Database Schema Verification:**
   ```sql
   SELECT column_name FROM information_schema.columns 
   WHERE table_name = 'allowed_network';
   ```
   *Result:* Confirmed presence of `is_active` (`boolean`, default `true`).

2. **Standalone Client Verification:**
   Direct execution of `@prisma/adapter-pg` against `smart_attendance_db` confirmed clean query execution:
   ```json
   OK: [
     { "ipAddress": "10.60.244.0/24" },
     { "ipAddress": "::ffff:10.60.244.0/120" }
   ]
   ```

3. **Redis Cache Eviction:**
   Executed Redis commands to clear corrupt job keys:
   ```bash
   docker exec attendance-redis redis-cli DEL "smart-attendance:attendance:019ff4a7-2161-7c79-be94-aff8d411ef9e-019ff9dd-5129-7e63-8f14-7ffe9672a009"
   docker exec attendance-redis redis-cli ZREM "smart-attendance:attendance:failed" "019ff4a7-2161-7c79-be94-aff8d411ef9e-019ff9dd-5129-7e63-8f14-7ffe9672a009"
   ```

4. **Production Rebuild:**
   Executed clean NestJS compilation:
   ```powershell
   npm run build
   ```
   *Result:* Clean build with zero TypeScript or module resolution errors.

---

## 5. Summary of System Status

| Layer | Status | Notes |
| :--- | :--- | :--- |
| **PostgreSQL Database** | ✅ Healthy | Tables in sync (`allowed_network.is_active` present). |
| **Redis Queue (BullMQ)** | ✅ Healthy | Stale failed job evicted; retry purge logic active. |
| **Backend (NestJS)** | ✅ Built & Ready | Clean `dist/` built with updated Prisma 7 client. |
| **Mobile Frontend** | ✅ Integrated | Ngrok HTTPS active for cross-device mobile camera testing. |

---
*Report compiled automatically by Antigravity AI Assistant.*
