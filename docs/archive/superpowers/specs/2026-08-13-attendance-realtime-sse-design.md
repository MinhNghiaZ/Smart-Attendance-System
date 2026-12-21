# Attendance Realtime Results — SSE over Redis Pub/Sub (Design)

**Status:** Approved
**Date:** 2026-08-13

## Goal

Deliver attendance (check-in) results in real time to two audiences:

1. **Student** — the result of their submitted check-in job (present / absent / failed).
2. **Lecturer** — a live feed of check-in updates for a class session they teach.

Transport is **SSE** (Server-Sent Events), broadcast over a **Redis pub/sub** channel so the design is multi-instance ready (worker and API may run in separate processes).

## Current state (verified)

- Student submits via `POST /attendance/check-in` → BullMQ job enqueued (`jobId = ${studentId}-${sessionId}`) → student polls `GET /attendance/jobs/:jobId/status` every 1.5s (`checkin/[session_id]/_hooks/index.ts`). Works end-to-end.
- `AttendanceProcessor` runs the 3-layer pipeline (IP → GPS → Face) and returns `{ attendanceId, status, failureReason? }`. On deterministic failures it writes `status: pending` + a `[AUTO] ...` note and returns `pending` + `failureReason`; retryable AI outages throw `AiServiceUnavailableException`.
- BullMQ job options: `removeOnComplete: { age: 1h, count: 1000 }`, `removeOnFail: { age: 24h }`.
- Lecturer UI (`classes/[id]`, dashboard) is 100% mock. No backend session/attendance API for lecturers exists.
- No SSE/WebSocket anywhere. `docs/master_plan.md:154` flags SSE vs polling as an open decision, recommending SSE given the BullMQ backend.
- `RedisService` (global module) exposes only `get/set/del/exists`. `@nestjs/bullmq@11.0.4` ships `QueueEventsHost`, `@QueueEventsListener`, `@OnQueueEvent`.
- Ownership paths: lecturer → `classSession.schedule.section.lecturerId`; student → jobId prefix `${studentId}-`.

## Architecture

```
┌────────────┐   completed/failed   ┌──────────────────┐  publish   ┌──────────────────────┐
│ BullMQ     │ ───────────────────▶ │ AttendanceEvent  │ ─────────▶ │ channel              │
│ attendance │  (QueueEventsHost)   │ Relay (publisher)│  Redis PUB │ smart-attendance:     │
│ queue      │                      └──────────────────┘            │   attendance:events   │
└────────────┘                                                     └──────────┬───────────┘
                                                    subscribe (ioredis dup)    │
                                                   ┌───────────────────────────▼──────────┐
                                                   │ AttendanceRealtimeService (the hub) │
                                                   │ per-job & per-session SSE fan-out   │
                                                   │ (runs in EVERY API instance)        │
                                                   └───────────────┬─────────────────────┘
                                             @Sse /jobs/:jobId/events   @Sse /sessions/:sessionId/live
```

- **Publisher (relay):** listens to BullMQ `QueueEvents` (Redis-backed, global event delivery — works regardless of which process runs the worker). Publishes a normalized app-level envelope to the channel. The processor is **not modified**.
- **Subscriber (hub):** runs in every API instance. Subscribes to the channel via a dedicated ioredis subscriber connection and fans out to that instance's local SSE clients.

Rationale for the channel: the SSE clients connect to a given API instance; the worker may run elsewhere. BullMQ's `QueueEvents` already delivers globally, but we republish a clean, enriched, versioned envelope so neither side depends on BullMQ's internal event format or job retention.

## Channel contract

- Channel: `smart-attendance:attendance:events` (matches BullMQ prefix `smart-attendance`).
- Envelope (JSON): `{ eventType: 'attendance-update', version: 1, publishedAt: ISO, jobId, studentId, sessionId, attendanceId, status: 'present'|'pending'|'failed', failureReason?, checkInMethod?, checkedInAt? }`
  - `status: 'present'` → all layers passed.
  - `status: 'pending'` + `failureReason` → deterministic layer failure (IP/GPS/face). Mirrors current polling semantics (student UI shows it as `absent`).
  - `status: 'failed'` → job failed (retries exhausted), `failureReason` from BullMQ.
- Relay and hub ship in the same repo; `version: 1` guards the contract.

## Backend components

### 1. `RedisService` pub/sub extension (`redis.service.ts`)

- `publish(channel: string, message: string): Promise<void>` — `client.publish` on the existing client.
- `subscribe(channel: string, handler: (message: string) => void): () => void`:
  - Dedicated ioredis subscriber connection via `this.client.duplicate()` with `maxRetriesPerRequest: null` (ioredis requirement: a subscribed connection may only issue `subscribe`/`unsubscribe`).
  - Internal `Map<channel, Set<handler>>`; a channel is subscribed once, handlers fan out.
  - Re-subscribe on reconnect (`ready` after `reconnect`).
  - Returns an unsubscribe function (removes handler; unsubscribes channel when the set empties).
- Global module — no provider wiring changes.

### 2. `AttendanceEventRelay` — publisher (`attendance/live/attendance-event.relay.ts`)

- `@QueueEventsListener(ATTENDANCE_QUEUE_NAME)` extending `QueueEventsHost`.
- `@OnQueueEvent('completed')`: `queue.getJob(jobId)` → read `job.data` (`studentId`, `sessionId`) + `job.returnvalue` (`attendanceId`, `status`, `failureReason`) → publish envelope (`status` mapped: `present` → `present`, else `pending` + `failureReason`).
- `@OnQueueEvent('failed')`: `queue.getJob(jobId)` → publish envelope with `status: 'failed'`, `failureReason: job.failedReason` (covers retry-exhausted AI outage — the processor can never return for that path).
- Failure-tolerant: a publish/logging error must not crash the relay; log and continue.

### 3. `AttendanceRealtimeService` — hub (`attendance/live/attendance-realtime.service.ts`)

- Subscribes to the channel via `RedisService.subscribe`; validates envelope (`version === 1`, required fields); routes to:
  - `Map<jobId, Set<Subject<MessageEvent>>>` — student streams.
  - `Map<sessionId, Set<Subject<MessageEvent>>>` — lecturer streams.
- Lecturer enrichment: on `attendance-update`, load `user.fullName`/`user.username` (Prisma) and emit a lecturer-shaped event. Low event volume → no cache.
- Student event shape (`checkin-result`): mirrors `JobStatusResponse` → `{ type: 'checkin-result', data: { jobId, status: 'processing'|'present'|'absent'|'failed', attendanceStatus?, failureReason?, attendanceId? } }`. Non-`present` results surface as `absent` to the student (preserves current `getJobStatus` behavior).
- Lecturer event shapes:
  - On connect: `{ type: 'snapshot', data: LiveRosterItem[] }`.
  - Live: `{ type: 'attendance-update', data: LiveAttendanceUpdateEvent }`.
- Connection lifecycle: per-connection `: ping` comment every 25s; remove subscriber in `Observable.finally`; 45s auto-timeout on student streams.
- Snapshot on connect:
  - Student: reuse `getJobStatus` logic (terminal state from queue, else `processing`), then live events.
  - Lecturer: DB query of `enrollment` + `user` + `attendance` for the session.

### 4. SSE endpoints (`attendance.controller.ts`)

Behind the existing global guard chain (Throttler → JwtAuth → Roles).

- `GET /attendance/jobs/:jobId/events` — `@Sse`, `@Roles('student')`. Ownership: `jobId` must start with `${req.user.sub}-`, else 403.
- `GET /attendance/sessions/:sessionId/live` — `@Sse`, `@Roles('lecturer')`. Ownership: `classSession.schedule.section.lecturerId === req.user.sub`, else 403.
- Existing `GET /attendance/jobs/:jobId/status` retained as the polling fallback.

### 5. Types (`attendance/types/attendance-realtime.types.ts`)

- `AttendanceRealtimeEnvelope` (channel contract).
- `CheckinResultEventData` (reuses `JobStatusResponse` shape).
- `LiveRosterItem` — `{ enrollmentId, studentId, fullName, username, status: 'present'|'pending'|'absent'|'late'|'excused', checkedInAt?, checkInMethod?, failureNote? }`.
- `LiveAttendanceUpdateEvent` — `{ sessionId, attendanceId, enrollmentId, studentId, fullName, username, status, failureReason?, checkedInAt?, checkInMethod? }`.

## Frontend (pluggable service)

- **`src/lib/realtime/event-source.ts`** — `createEventSource(path, { withCredentials = true })` wrapper around native `EventSource`: auto-reconnect with backoff, `close()`, typed `onMessage` callback.
- **`useCheckinResult(jobId)`** (replaces `startPolling` in `checkin/[session_id]/_hooks/index.ts`): tries SSE first; falls back to the existing 1.5s polling on connect failure/timeout; `NEXT_PUBLIC_REALTIME_MODE=mock` forces the mock emitter. Returns `{ status: 'idle'|'processing'|'result'|'failed', result }`.
- **`useLiveAttendance(sessionId)`** — typed hook returning `{ snapshot, updates, connectionState: 'connecting'|'open'|'closed'|'mock', mockFeed }`. Mock mode generates a fake roster + timed updates so the lecturer `classes/[id]` `AttendanceTable` can plug in later with no changes. No lecturer UI rewrite in this task.
- Student checkin page swaps polling for `useCheckinResult`.

## Security

- All three SSE endpoints sit behind the global guard chain; roles via `@Roles`.
- Ownership always server-side: student ↔ their own job (jobId prefix); lecturer ↔ sessions of their sections. Never trust client-supplied session/roster.
- SSE carries cookies: `EventSource` with `withCredentials: true`; backend CORS already `credentials: true`.
- No room coordinates/radius/geofence data leaks in any SSE payload — statuses and names only.

## Testing (TDD, `npm test` — no DB)

- `RedisService`: publish calls `client.publish`; subscribe registers/dedupes handlers, unsubscribes empty channels, resubscribes on reconnect.
- `AttendanceEventRelay`: `completed` → correct envelope; `failed` → `status: 'failed'`; getJob-missing handled.
- `AttendanceRealtimeService`: routes to correct job/session subscribers only; lecturer enrichment; heartbeat emission; student timeout; unsubscribe on close; invalid envelope ignored.
- `AttendanceController`: `@Sse` wiring + ownership checks (unit, mocked hub).
- Full SSE e2e requires live Postgres + Redis (documented; not in default `npm test`).

## Out of scope (explicit)

- Lecturer session-list API (`/lecturer/...`) and ownership-driven listing.
- Replacing the lecturer mock roster UI (`classes/[id]`).
- Session controls (open/lock/toggle validation layers).
- These wire into the pluggable service later.

## Remaining debt (accepted)

- Redis subscriber connection lifecycle + reconnect/resubscribe lives in `RedisService` (tested, but the new tricky seam).
- Channel messages are fire-and-forget — a down hub misses them; corrected by snapshot-on-connect (DB + queue state).
- Envelope `version: 1` must be bumped in lockstep on both sides (same repo).
- Per-instance local SSE fan-out remains — correct under multi-instance; only future shared-state fan-out would replace it.
- BullMQ `removeOnComplete` (1h) means a student reconnecting to a long-completed job gets 404 — acceptable for a one-shot check-in result.
