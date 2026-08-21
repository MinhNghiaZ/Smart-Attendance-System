# Walkthrough — Automated Scheduled Jobs / Cron Jobs

This document details the architectural implementation and verification results for the 3 scheduled cron jobs in the Smart Attendance System backend.

---

## 1. Summary of Changes

### Infrastructure Layer
- **Package Integration**: Installed `@nestjs/schedule` and `@types/cron`.
- **Shared Vietnam Timezone Utilities**: Updated [session-status.util.ts](file:///d:/Smart-Attendance-System/backend/src/common/utils/session-status.util.ts) with `getVietnamNow()`, `getVietnamTodayStr()`, and `combineDateAndTime()`.
- **Distributed Mutex Lock**: Created [redis-lock.service.ts](file:///d:/Smart-Attendance-System/backend/src/jobs/services/redis-lock.service.ts) supporting:
  - Atomic `SET key token PX ttl NX` lock acquisition.
  - Heartbeat timer renewal via Lua script (`pexpire`).
  - Safe token-validated release via Lua script (`del`).
  - Abort signal propagation if lock is lost.
- **Exposed Client in RedisService**: Added `getClient()` in [redis.service.ts](file:///d:/Smart-Attendance-System/backend/src/redis/redis.service.ts) for raw Redis Lua evaluations.

---

### Scheduled Tasks Layer

#### Job 1: Automatic Class Session Generation
- **File**: [session-generation.job.ts](file:///d:/Smart-Attendance-System/backend/src/jobs/tasks/session-generation.job.ts)
- **Schedule**: `0 2 * * *` (Daily at 02:00 AM Asia/Ho_Chi_Minh).
- **Core Logic**:
  - Scans all `section_schedule` belonging to active/upcoming semesters (`semesterEndDate >= today`).
  - Calculates matching weekday dates between `max(schedule.startDate, semester.semesterStartDate)` and `min(schedule.endDate, semester.semesterEndDate)`.
  - Filters out existing session dates before creating to ensure idempotency.
  - Uses per-schedule database transactions and logs results to `audit_log`.

#### Job 2: Encrypted Attendance Image Cleanup
- **File**: [attendance-image-cleanup.job.ts](file:///d:/Smart-Attendance-System/backend/src/jobs/tasks/attendance-image-cleanup.job.ts)
- **Schedule**: `0 3 * * 0` (Weekly on Sunday at 03:00 AM Asia/Ho_Chi_Minh).
- **Core Logic**:
  - Targets `attendance_details` for closed semesters (`semesterEndDate < cutoffDate` and `isActive = false`).
  - Configurable grace period via `CRON_IMAGE_RETENTION_GRACE_DAYS` (default 0).
  - Drains backlogs in batches of 500 records in a while-loop protected by active Redis heartbeat lock.
  - Deletes physical `.enc` files from `storage/attendance/` and updates `imagePath` to `[PURGED_BY_RETENTION_POLICY]`.
  - Strictly isolates and protects biometric registration templates in `storage/biometrics/`.

#### Job 3: Class Session Status Synchronization
- **File**: [session-status-update.job.ts](file:///d:/Smart-Attendance-System/backend/src/jobs/tasks/session-status-update.job.ts)
- **Schedule**: `*/5 * * * *` (Every 5 minutes, Asia/Ho_Chi_Minh).
- **Core Logic**:
  - **scheduled -> ongoing**: Today's sessions when current time is within `[startTime, endTime]`.
  - **ongoing -> completed**: Sessions past `endTime` or past dates.
  - **Recovery (scheduled -> completed)**: Sessions that missed the cron window during downtime are marked completed with historical `startedAt` and `endedAt` reconstructed from scheduled times.
  - Never mutates `cancelled` sessions.

---

### Module Registration & Configuration
- **Module**: [jobs.module.ts](file:///d:/Smart-Attendance-System/backend/src/jobs/jobs.module.ts) importing `ScheduleModule.forRoot()`, `DatabaseModule`, `AttendanceModule`, and `ConfigModule`.
- **App Module**: Registered `JobsModule` in [app.module.ts](file:///d:/Smart-Attendance-System/backend/src/app.module.ts).
- **Configuration & Validation**: Added cron options to [configuration.ts](file:///d:/Smart-Attendance-System/backend/src/config/configuration.ts), [env.validation.ts](file:///d:/Smart-Attendance-System/backend/src/config/env.validation.ts), and documented them in [.env.example](file:///d:/Smart-Attendance-System/backend/.env.example).

---

## 2. Verification & Testing

### TypeScript Compilation
Executed `npm run build` (`nest build`):
```text
> backend@0.0.1 build
> nest build
Exit code: 0 (No compilation errors)
```

### Unit Tests
Executed `npx jest src/jobs/ --verbose`:
```text
PASS src/jobs/services/redis-lock.service.spec.ts
  RedisLockService
    √ should return a LockHandle when the key is free (4 ms)
    √ should return null when the key is already locked (4 ms)
    √ should call eval with the release Lua script on release() (4 ms)
    √ should set isAborted() = true when heartbeat renewal returns 0 (8 ms)
    √ should renew the lock on each heartbeat tick when token is valid (9 ms)
    √ should stop the heartbeat and release after calling release() (6 ms)
    √ should not depend on host timezone (getVietnamNow sanity check) (3 ms)

PASS src/jobs/tasks/session-generation.job.spec.ts
  SessionGenerationJob
    √ should skip execution if the lock is already held (20 ms)
    √ should generate sessions for correct weekday dates within semester bounds (5 ms)
    √ should not generate duplicate sessions for already-existing dates (5 ms)
    √ should skip schedules for expired semesters (semesterEndDate < today) (4 ms)
    √ should continue processing remaining schedules if one fails (10 ms)
    √ should always release the lock even when the job crashes (12 ms)
    √ should verify cron decorator uses Asia/Ho_Chi_Minh timezone (2 ms)

PASS src/jobs/tasks/session-status-update.job.spec.ts
  SessionStatusUpdateJob
    √ should skip if lock is already held (13 ms)
    √ should transition scheduled → ongoing when current time is within session window (3 ms)
    √ should transition ongoing → completed when the session has passed endTime (4 ms)
    √ should recover scheduled → completed with scheduled timestamps (not now) (2 ms)
    √ should never modify cancelled sessions (3 ms)
    √ should always release the lock even when the job crashes (19 ms)

PASS src/jobs/tasks/attendance-image-cleanup.job.spec.ts
  AttendanceImageCleanupJob
    √ should skip if lock is already held (18 ms)
    √ should drain all records in multiple batches (e.g. 1,200 records in 3 batches) (14 ms)
    √ should update imagePath to tombstone value after file deletion (4 ms)
    √ should continue batch processing when an individual file deletion fails (ENOENT-like) (2 ms)
    √ should never delete biometric storage paths (storage/biometrics/) (3 ms)
    √ should apply graceDays correctly to cutoffDate (2 ms)
    √ should write failure audit log when job crashes and still release lock (12 ms)
    √ should not process records from active or upcoming semesters (3 ms)

Test Suites: 4 passed, 4 total
Tests:       28 passed, 28 total
Snapshots:   0 total
Time:        2.151 s
```

### Full Test Suite
Ran entire backend test suite:
- **Total Test Suites**: 32 passed, 32 total
- **Total Tests**: 294 passed, 294 total
