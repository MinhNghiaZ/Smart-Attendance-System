# Attendance Realtime Results — SSE over Redis Pub/Sub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver check-in results in real time to the student (SSE replacing 1.5s polling) and to a lecturer session feed (SSE), broadcast over a Redis pub/sub channel so worker and API can run in separate processes.

**Architecture:** A `AttendanceEventRelay` (publisher) listens to BullMQ `QueueEvents` for the `attendance` queue and publishes a normalized envelope to Redis channel `smart-attendance:attendance:events`. `AttendanceRealtimeService` (hub) runs in every API instance, subscribes to the channel, and fans out to local SSE clients. Two `@Sse` endpoints: `GET /attendance/jobs/:jobId/events` (student) and `GET /attendance/sessions/:sessionId/live` (lecturer). Existing polling endpoint is kept as the student fallback.

**Tech Stack:** NestJS 11, `@nestjs/bullmq@11.0.4` (`QueueEventsHost`, `@QueueEventsListener`, `@OnQueueEvent`), ioredis, RxJS, Prisma 7. Frontend: Next.js 16, native `EventSource`, React hooks.

## Global Constraints

- Backend jest config (in `package.json`): `rootDir: src`, `testRegex: .*\.spec\.ts$`, ts-jest. Spec files live beside their source under `src/`. Run with `npm test` from `backend/` — no DB or Redis needed for unit tests.
- Backend lint: `npm run lint` (eslint with `--fix`, mutates files). Build: `npm run build`.
- Frontend: `npm run lint` (eslint), `npm run build` (Next.js). No test framework — verify via lint + build.
- TypeScript `module`/`moduleResolution: nodenext` — use the existing relative-import style (`../redis/redis.service`). No `@types` additions expected; RxJS and ioredis types are bundled.
- `RedisService` is a `@Global` module — inject without importing `RedisModule`. `PrismaService` comes from `DatabaseModule` (already imported by `AttendanceModule`).
- Prisma relation names (verified in schema): `ClassSession.schedule` → `SectionSchedule`; `SectionSchedule.section` → `ClassSection`; `ClassSection.sectionSchedules` → `SectionSchedule[]`; `SectionSchedule.classSessions` → `ClassSession[]`; `ClassSection.lecturerId`; `ClassSection.enrollments` → `Enrollment[]`; `Enrollment.section`; `Enrollment.attendances` → `Attendance[]`.
- BullMQ queue facts: queue name `attendance`, prefix `smart-attendance`, job name `submit-attendance`, `jobId = ${studentId}-${sessionId}`. `removeOnComplete: { age: 1h, count: 1000 }` — `getJob` may return null after expiry; relays must skip null.
- `AttendanceSubmissionJobResult` = `{ attendanceId: string; status: 'pending'|'present'|'absent'|'late'|'excused'; failureReason?: string }`. Processor returns `pending` + `failureReason` on deterministic layer failures; `present` on success; throws on retryable AI errors (job lands in `failed`).
- Student UI contract (`CheckinResult.status`): `present | absent | failed`. Any non-`present` deterministic failure surfaces as `absent`; job failure surfaces as `failed`.
- ioredis: a subscribed connection must be a `duplicate()` with `maxRetriesPerRequest: null` and may only run subscribe/unsubscribe commands.
- SSE heartbeats: emit `{ type: 'ping', data: <ISO string> }` every 25s.
- SSE student streams auto-close after 45s (`JOB_EVENT_TIMEOUT_MS`).
- Frontend API base: `process.env.NEXT_PUBLIC_API_URL || ''` (same rule as `src/lib/api-client.ts`).
- Do not modify `AttendanceProcessor` — it is tested and unchanged by design.

---

### Task 1: `RedisService` pub/sub extension

**Files:**
- Modify: `backend/src/redis/redis.service.ts`
- Test: `backend/src/redis/redis.service.spec.ts` (create)

**Interfaces:**
- Produces: `RedisService.publish(channel: string, message: string): Promise<void>`; `RedisService.subscribe(channel: string, handler: (message: string) => void): Promise<() => void>` (unsubscribe fn). Task 2's relay and Task 3's hub consume these.

- [ ] **Step 1: Write the failing test**

Create `backend/src/redis/redis.service.spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';

const emitted = jest.fn();

jest.mock('ioredis', () => {
  class MockRedis {
    static instances: MockRedis[] = [];
    private readonly handlers = new Map<string, Set<(...args: unknown[]) => void>>();
    readonly subscribedChannels: string[] = [];
    constructor(private readonly opts: Record<string, unknown> = {}) {
      MockRedis.instances.push(this);
    }
    on(event: string, handler: (...args: unknown[]) => void): this {
      const set = this.handlers.get(event) ?? new Set<(...args: unknown[]) => void>();
      set.add(handler);
      this.handlers.set(event, set);
      return this;
    }
    emit(event: string, ...args: unknown[]): void {
      this.handlers.get(event)?.forEach((h) => h(...args));
    }
    readonly publish = jest.fn(async () => 1);
    readonly subscribe = jest.fn(async (...channels: string[]) => {
      this.subscribedChannels.push(...channels);
    });
    readonly unsubscribe = jest.fn(async () => {});
    readonly quit = jest.fn(async () => {});
    duplicate = jest.fn(function (this: MockRedis, opts?: Record<string, unknown>) {
      return new MockRedis({ ...this.opts, ...opts });
    });
  }
  return { default: MockRedis };
});

describe('RedisService pub/sub', () => {
  let service: RedisService;
  let mainClient: any;
  let subClient: any;

  beforeEach(async () => {
    emitted.mockClear();
    (jest.requireMock('ioredis').default as any).instances = [];
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedisService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: unknown) =>
              key === 'redis.host' ? 'localhost' : key === 'redis.port' ? 6379 : fallback,
            ),
          },
        },
      ],
    }).compile();

    service = module.get(RedisService);
    await service.onModuleInit();
    const instances = (jest.requireMock('ioredis').default as any).instances;
    mainClient = instances[0];
    subClient = instances[1];
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  it('publishes to a channel', async () => {
    await service.publish('ch:1', 'hello');
    expect(mainClient.publish).toHaveBeenCalledWith('ch:1', 'hello');
  });

  it('registers a handler and receives messages for the channel', async () => {
    const unsubscribe = await service.subscribe('ch:1', emitted);
    expect(subClient.subscribe).toHaveBeenCalledWith('ch:1');
    subClient.emit('message', 'ch:1', 'payload');
    expect(emitted).toHaveBeenCalledWith('payload');
    await unsubscribe();
    expect(subClient.unsubscribe).toHaveBeenCalledWith('ch:1');
    subClient.emit('message', 'ch:1', 'payload-2');
    expect(emitted).not.toHaveBeenCalledWith('payload-2');
  });

  it('subscribes a channel once for multiple handlers', async () => {
    await service.subscribe('ch:1', jest.fn());
    await service.subscribe('ch:1', jest.fn());
    expect(subClient.subscribe).toHaveBeenCalledTimes(1);
  });

  it('resubscribes all channels when the connection becomes ready', async () => {
    await service.subscribe('ch:1', emitted);
    subClient.emit('ready');
    expect(subClient.subscribe).toHaveBeenLastCalledWith(['ch:1']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run in `backend/`: `npx jest src/redis/redis.service.spec.ts`
Expected: FAIL — `publish`/`subscribe` do not exist on the service.

- [ ] **Step 3: Implement pub/sub in `RedisService`**

Add fields and methods to `backend/src/redis/redis.service.ts` (keep the existing key/value methods and fail-closed contract):

```ts
private subscriberClient: Redis | null = null;
private readonly subscriberHandlers = new Map<string, Set<(message: string) => void>>();

async publish(channel: string, message: string): Promise<void> {
  await this.client.publish(channel, message);
}

async subscribe(channel: string, handler: (message: string) => void): Promise<() => void> {
  const client = this.getSubscriberClient();
  const handlers = this.subscriberHandlers.get(channel) ?? new Set<(message: string) => void>();
  handlers.add(handler);
  this.subscriberHandlers.set(channel, handlers);
  if (handlers.size === 1) {
    await client.subscribe(channel);
  }
  return () => {
    handlers.delete(handler);
    if (handlers.size === 0) {
      this.subscriberHandlers.delete(channel);
      client.unsubscribe(channel);
    }
  };
}

private getSubscriberClient(): Redis {
  if (this.subscriberClient) return this.subscriberClient;
  this.subscriberClient = this.client.duplicate({
    maxRetriesPerRequest: null,
    connectTimeout: 5000,
  });
  this.subscriberClient.on('message', (channel: string, message: string) => {
    this.subscriberHandlers.get(channel)?.forEach((h) => h(message));
  });
  this.subscriberClient.on('ready', () => {
    const channels = [...this.subscriberHandlers.keys()];
    if (channels.length > 0) {
      this.subscriberClient?.subscribe(channels);
    }
  });
  return this.subscriberClient;
}
```

Update `onModuleDestroy` to also quit the subscriber connection:

```ts
async onModuleDestroy(): Promise<void> {
  await this.client.quit();
  await this.subscriberClient?.quit();
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run in `backend/`: `npx jest src/redis/redis.service.spec.ts`
Expected: PASS (all 4 tests).

- [ ] **Step 5: Run the full unit suite**

Run in `backend/`: `npm test`
Expected: all existing suites still pass.

- [ ] **Step 6: Commit**

```bash
git add backend/src/redis/redis.service.ts backend/src/redis/redis.service.spec.ts
git commit -m "feat(redis): add pub/sub support with resubscribe-on-reconnect"
```

---

### Task 2: Realtime channel types

**Files:**
- Create: `backend/src/attendance/types/attendance-realtime.types.ts`

**Interfaces:**
- Produces: `ATTENDANCE_EVENTS_CHANNEL`, `AttendanceRealtimeEnvelope`, `CheckinResultEventData`, `LiveRosterItem`, `LiveAttendanceUpdateEvent`. Consumed by Tasks 3, 4, 5.

- [ ] **Step 1: Create the types file**

Create `backend/src/attendance/types/attendance-realtime.types.ts`:

```ts
export const ATTENDANCE_EVENTS_CHANNEL = 'smart-attendance:attendance:events';
export const ATTENDANCE_EVENTS_VERSION = 1;

export type AttendanceRealtimeStatus = 'present' | 'pending' | 'failed';

/** Wire contract between AttendanceEventRelay (publisher) and the hub. */
export interface AttendanceRealtimeEnvelope {
  eventType: 'attendance-update';
  version: typeof ATTENDANCE_EVENTS_VERSION;
  publishedAt: string;
  jobId: string;
  studentId: string;
  sessionId: string;
  attendanceId: string;
  status: AttendanceRealtimeStatus;
  failureReason?: string;
  checkInMethod?: string;
  checkedInAt?: string;
}

export type CheckinResultStatus = 'processing' | 'present' | 'absent' | 'failed';

/** Mirrors the existing JobStatusResponse shape so the student UI is unchanged. */
export interface CheckinResultEventData {
  jobId: string;
  status: CheckinResultStatus;
  attendanceStatus?: string;
  failureReason?: string;
  attendanceId?: string;
}

export interface LiveRosterItem {
  enrollmentId: string;
  studentId: string;
  fullName: string;
  username: string;
  status: string;
  checkedInAt?: string;
  checkInMethod?: string;
  note?: string;
}

export interface LiveAttendanceUpdateEvent extends LiveRosterItem {
  sessionId: string;
  attendanceId: string;
  failureReason?: string;
}
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/attendance/types/attendance-realtime.types.ts
git commit -m "feat(attendance): add realtime channel and SSE event types"
```

---

### Task 3: `AttendanceEventRelay` — publisher

**Files:**
- Create: `backend/src/attendance/live/attendance-event.relay.ts`
- Test: `backend/src/attendance/live/attendance-event.relay.spec.ts` (create)

**Interfaces:**
- Consumes: `RedisService.publish(channel, message)` (Task 1), `@InjectQueue(ATTENDANCE_QUEUE_NAME)`, channel/types from Task 2.
- Produces: a provider listening to BullMQ `completed`/`failed` that publishes `AttendanceRealtimeEnvelope` JSON to `ATTENDANCE_EVENTS_CHANNEL`.

- [ ] **Step 1: Write the failing test**

Create `backend/src/attendance/live/attendance-event.relay.spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { AttendanceEventRelay } from './attendance-event.relay';
import { RedisService } from '../../redis/redis.service';
import {
  ATTENDANCE_EVENTS_CHANNEL,
  AttendanceRealtimeEnvelope,
} from '../types/attendance-realtime.types';

describe('AttendanceEventRelay', () => {
  let relay: AttendanceEventRelay;
  let publish: jest.Mock;

  const queue = {
    getJob: jest.fn(),
  } as any;

  beforeEach(async () => {
    publish = jest.fn(async () => {});
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceEventRelay,
        { provide: RedisService, useValue: { publish } },
        { provide: 'BullQueue_attendance', useValue: queue },
      ],
    }).compile();
    relay = module.get(AttendanceEventRelay);
  });

  afterEach(() => jest.clearAllMocks());

  const completedJob = () =>
    Promise.resolve({
      name: 'submit-attendance',
      data: { studentId: 'stu-1', sessionId: 'sess-1', checkInMethod: 'SELF_CHECKIN' },
      returnvalue: { attendanceId: 'att-1', status: 'present' },
    });

  it('publishes a present envelope on completed', async () => {
    queue.getJob.mockImplementation(completedJob);
    await relay['onCompleted']({ jobId: 'stu-1-sess-1' });
    expect(publish).toHaveBeenCalledTimes(1);
    const [channel, raw] = publish.mock.calls[0];
    expect(channel).toBe(ATTENDANCE_EVENTS_CHANNEL);
    const envelope = JSON.parse(raw) as AttendanceRealtimeEnvelope;
    expect(envelope).toMatchObject({
      eventType: 'attendance-update',
      version: 1,
      jobId: 'stu-1-sess-1',
      studentId: 'stu-1',
      sessionId: 'sess-1',
      attendanceId: 'att-1',
      status: 'present',
      checkInMethod: 'SELF_CHECKIN',
    });
  });

  it('maps a failed-layer completion to pending + failureReason', async () => {
    queue.getJob.mockResolvedValue({
      name: 'submit-attendance',
      data: { studentId: 'stu-1', sessionId: 'sess-1' },
      returnvalue: { attendanceId: 'att-1', status: 'pending', failureReason: 'IP_NOT_ALLOWED' },
    });
    await relay['onCompleted']({ jobId: 'stu-1-sess-1' });
    const envelope = JSON.parse(publish.mock.calls[0][1]) as AttendanceRealtimeEnvelope;
    expect(envelope.status).toBe('pending');
    expect(envelope.failureReason).toBe('IP_NOT_ALLOWED');
  });

  it('publishes a failed envelope on job failure', async () => {
    queue.getJob.mockResolvedValue({
      name: 'submit-attendance',
      data: { studentId: 'stu-1', sessionId: 'sess-1' },
    });
    await relay['onFailed']({ jobId: 'stu-1-sess-1', failedReason: 'AI_TIMEOUT' });
    const envelope = JSON.parse(publish.mock.calls[0][1]) as AttendanceRealtimeEnvelope;
    expect(envelope.status).toBe('failed');
    expect(envelope.failureReason).toBe('AI_TIMEOUT');
  });

  it('skips silently when the job is missing or not an attendance job', async () => {
    queue.getJob.mockResolvedValue(null);
    await relay['onCompleted']({ jobId: 'stu-1-sess-1' });
    expect(publish).not.toHaveBeenCalled();
  });
});
```

Note: `'BullQueue_attendance'` is the injection token `@nestjs/bullmq` generates for `@InjectQueue('attendance')` (`getQueueToken('attendance')`). Verify at runtime: if the token differs, run the failing test and read the thrown DI error for the exact token string, then update the provider key.

- [ ] **Step 2: Run test to verify it fails**

Run in `backend/`: `npx jest src/attendance/live/attendance-event.relay.spec.ts`
Expected: FAIL — `onCompleted`/`onFailed` not found.

- [ ] **Step 3: Implement the relay**

Create `backend/src/attendance/live/attendance-event.relay.ts`:

```ts
import { Injectable, Logger } from '@nestjs/common';
import {
  InjectQueue,
  OnQueueEvent,
  QueueEventsHost,
  QueueEventsListener,
} from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { RedisService } from '../../redis/redis.service';
import {
  ATTENDANCE_QUEUE_NAME,
  ATTENDANCE_SUBMIT_JOB_NAME,
} from '../constants/attendance-queue.constants';
import type {
  AttendanceSubmissionJobData,
  AttendanceSubmissionJobResult,
} from '../types/attendance-job.types';
import {
  ATTENDANCE_EVENTS_CHANNEL,
  AttendanceRealtimeEnvelope,
} from '../types/attendance-realtime.types';

/**
 * AttendanceEventRelay — publishes attendance outcomes to the Redis
 * realtime channel. Listens to BullMQ QueueEvents (Redis-backed, global)
 * so it works whether or not the worker runs in this process.
 *
 * Only terminal outcomes are published (completed / failed). Non-terminal
 * states never leave the queue.
 */
@QueueEventsListener(ATTENDANCE_QUEUE_NAME)
@Injectable()
export class AttendanceEventRelay extends QueueEventsHost {
  private readonly logger = new Logger(AttendanceEventRelay.name);

  constructor(
    @InjectQueue(ATTENDANCE_QUEUE_NAME)
    private readonly queue: Queue<AttendanceSubmissionJobData, AttendanceSubmissionJobResult>,
    private readonly redis: RedisService,
  ) {
    super();
  }

  @OnQueueEvent('completed')
  async onCompleted(event: { jobId: string }): Promise<void> {
    const job = await this.queue.getJob(event.jobId);
    if (!job || job.name !== ATTENDANCE_SUBMIT_JOB_NAME) return;
    const result = job.returnvalue as AttendanceSubmissionJobResult;
    await this.publish({
      eventType: 'attendance-update',
      version: 1,
      publishedAt: new Date().toISOString(),
      jobId: event.jobId,
      studentId: job.data.studentId,
      sessionId: job.data.sessionId,
      attendanceId: result.attendanceId,
      status: result.status === 'present' ? 'present' : 'pending',
      failureReason: result.failureReason,
      checkInMethod: job.data.checkInMethod,
      checkedInAt: new Date().toISOString(),
    });
  }

  @OnQueueEvent('failed')
  async onFailed(event: { jobId: string; failedReason: string }): Promise<void> {
    const job = await this.queue.getJob(event.jobId);
    if (!job || job.name !== ATTENDANCE_SUBMIT_JOB_NAME) return;
    await this.publish({
      eventType: 'attendance-update',
      version: 1,
      publishedAt: new Date().toISOString(),
      jobId: event.jobId,
      studentId: job.data.studentId,
      sessionId: job.data.sessionId,
      attendanceId: '',
      status: 'failed',
      failureReason: event.failedReason,
      checkInMethod: job.data.checkInMethod,
    });
  }

  private async publish(envelope: AttendanceRealtimeEnvelope): Promise<void> {
    try {
      await this.redis.publish(ATTENDANCE_EVENTS_CHANNEL, JSON.stringify(envelope));
    } catch (err) {
      this.logger.error(`Failed to publish attendance event: ${(err as Error).message}`);
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run in `backend/`: `npx jest src/attendance/live/attendance-event.relay.spec.ts`
Expected: PASS (4 tests). If the DI token assertion fails, update the provider key in the spec to the token reported by NestJS.

- [ ] **Step 5: Register the relay provider**

In `backend/src/attendance/attendance.module.ts`, add `AttendanceEventRelay` to `providers` and its import:

```ts
import { AttendanceEventRelay } from './live/attendance-event.relay';
```

```ts
providers: [AttendanceService, AttendanceProcessor, AttendanceEventRelay],
```

- [ ] **Step 6: Run tests + build**

Run in `backend/`: `npm test` then `npm run build`
Expected: all pass; build succeeds (verifies the relay compiles within the module).

- [ ] **Step 7: Commit**

```bash
git add backend/src/attendance/live/attendance-event.relay.ts backend/src/attendance/live/attendance-event.relay.spec.ts backend/src/attendance/attendance.module.ts
git commit -m "feat(attendance): relay BullMQ outcomes to Redis realtime channel"
```

---

### Task 4: `AttendanceRealtimeService` — the hub

**Files:**
- Create: `backend/src/attendance/live/attendance-realtime.service.ts`
- Test: `backend/src/attendance/live/attendance-realtime.service.spec.ts` (create)

**Interfaces:**
- Consumes: `RedisService.subscribe` (Task 1), `AttendanceService.getJobStatus(jobId): Promise<JobStatusResponse>` (existing — returns `{ status: 'processing'|'present'|'absent'|'failed', attendanceStatus?, failureReason?, attendanceId? }`, throws `NotFoundException` when the job is gone), types from Task 2.
- Produces: `jobEvents(jobId: string): Observable<MessageEvent>`, `sessionEvents(sessionId: string): Observable<MessageEvent>`, `assertLecturerOwnsSession(sessionId: string, lecturerId: string): Promise<void>`. Consumed by Task 5.

- [ ] **Step 1: Write the failing test**

Create `backend/src/attendance/live/attendance-realtime.service.spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AttendanceRealtimeService } from './attendance-realtime.service';
import { RedisService } from '../../redis/redis.service';
import { PrismaService } from '../../database/prisma.service';
import { AttendanceService } from '../attendance.service';
import { ATTENDANCE_EVENTS_CHANNEL } from '../types/attendance-realtime.types';

describe('AttendanceRealtimeService', () => {
  let service: AttendanceRealtimeService;
  let channelHandler: ((message: string) => void) | null;
  let getJobStatus: jest.Mock;

  const prisma = {
    classSession: { findUnique: jest.fn(), findFirst: jest.fn() },
    enrollment: { findMany: jest.fn(), findFirst: jest.fn() },
  } as any;

  const redis = {
    subscribe: jest.fn(async (_channel: string, handler: (m: string) => void) => {
      channelHandler = handler;
      return () => {
        channelHandler = null;
      };
    }),
  } as any;

  const collect = (source: any, count = Infinity) => {
    const events: any[] = [];
    return new Promise<any[]>((resolve, reject) => {
      source.subscribe({
        next: (e: any) => {
          events.push(e);
          if (events.length >= count) resolve(events);
        },
        error: reject,
        complete: () => resolve(events),
      });
    });
  };

  beforeEach(async () => {
    channelHandler = null;
    getJobStatus = jest.fn();
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceRealtimeService,
        { provide: RedisService, useValue: redis },
        { provide: PrismaService, useValue: prisma },
        { provide: AttendanceService, useValue: { getJobStatus } },
      ],
    }).compile();
    service = module.get(AttendanceRealtimeService);
    await service.onModuleInit();
    expect(redis.subscribe).toHaveBeenCalledWith(ATTENDANCE_EVENTS_CHANNEL, expect.any(Function));
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  const emitEnvelope = (overrides: Record<string, unknown> = {}) => {
    channelHandler?.(
      JSON.stringify({
        eventType: 'attendance-update',
        version: 1,
        publishedAt: new Date().toISOString(),
        jobId: 'stu-1-sess-1',
        studentId: 'stu-1',
        sessionId: 'sess-1',
        attendanceId: 'att-1',
        status: 'present',
        ...overrides,
      }),
    );
  };

  it('emits the initial job state then completes on terminal state', async () => {
    getJobStatus.mockResolvedValue({ jobId: 'stu-1-sess-1', status: 'present', attendanceId: 'att-1' });
    const events = await collect(service.jobEvents('stu-1-sess-1'));
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('checkin-result');
    expect(events[0].data.status).toBe('present');
  });

  it('relays a live checkin-result event for a processing job', async () => {
    getJobStatus.mockResolvedValue({ jobId: 'stu-1-sess-1', status: 'processing' });
    const pending = collect(service.jobEvents('stu-1-sess-1'), 1);
    await new Promise((r) => setTimeout(r, 10));
    emitEnvelope();
    const events = await pending;
    expect(events[0].data).toMatchObject({ jobId: 'stu-1-sess-1', status: 'present' });
  });

  it('completes a job stream with failed after the 45s timeout', async () => {
    getJobStatus.mockResolvedValue({ jobId: 'stu-1-sess-1', status: 'processing' });
    const events = await collect(service.jobEvents('stu-1-sess-1'));
    expect(events).toEqual([]);
  }, 46_000);

  it('maps a pending envelope to absent for the student', async () => {
    getJobStatus.mockResolvedValue({ jobId: 'stu-1-sess-1', status: 'processing' });
    const pending = collect(service.jobEvents('stu-1-sess-1'), 1);
    await new Promise((r) => setTimeout(r, 10));
    emitEnvelope({ status: 'pending', failureReason: 'IP_NOT_ALLOWED' });
    const events = await pending;
    expect(events[0].data.status).toBe('absent');
    expect(events[0].data.failureReason).toBe('IP_NOT_ALLOWED');
  });

  it('ignores malformed and version-mismatched envelopes', async () => {
    getJobStatus.mockResolvedValue({ jobId: 'stu-1-sess-1', status: 'processing' });
    const pending = collect(service.jobEvents('stu-1-sess-1'), 1);
    await new Promise((r) => setTimeout(r, 10));
    channelHandler?.('not-json');
    channelHandler?.(JSON.stringify({ eventType: 'attendance-update', version: 99 }));
    emitEnvelope();
    const events = await pending;
    expect(events).toHaveLength(1);
  });

  it('emits a lecturer snapshot then live attendance-update events', async () => {
    prisma.classSession.findUnique.mockResolvedValue({
      schedule: { sectionId: 'sec-1' },
    });
    prisma.enrollment.findMany.mockResolvedValue([
      {
        enrollmentId: 'e-1',
        student: { userId: 'stu-1', fullName: 'Nguyen Van A', username: 'stu_a' },
        attendances: [],
      },
    ]);
    prisma.enrollment.findFirst.mockResolvedValue({
      enrollmentId: 'e-1',
      student: { fullName: 'Nguyen Van A', username: 'stu_a' },
    });

    const eventsPromise = collect(service.sessionEvents('sess-1'), 2);
    await new Promise((r) => setTimeout(r, 10));
    emitEnvelope();
    const events = await eventsPromise;

    expect(events[0].type).toBe('snapshot');
    expect(events[0].data[0]).toMatchObject({ enrollmentId: 'e-1', fullName: 'Nguyen Van A' });
    expect(events[1].type).toBe('attendance-update');
    expect(events[1].data).toMatchObject({
      sessionId: 'sess-1',
      enrollmentId: 'e-1',
      fullName: 'Nguyen Van A',
      status: 'present',
    });
  });

  it('rejects a session the lecturer does not teach', async () => {
    prisma.classSession.findFirst.mockResolvedValue(null);
    await expect(service.assertLecturerOwnsSession('sess-1', 'lec-2')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run in `backend/`: `npx jest src/attendance/live/attendance-realtime.service.spec.ts`
Expected: FAIL — service/methods missing.

- [ ] **Step 3: Implement the hub**

Create `backend/src/attendance/live/attendance-realtime.service.ts`:

```ts
import {
  ForbiddenException,
  Injectable,
  Logger,
  MessageEvent,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Observable, ReplaySubject, Subject, Subscriber, timer } from 'rxjs';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { AttendanceService } from '../attendance.service';
import {
  ATTENDANCE_EVENTS_CHANNEL,
  AttendanceRealtimeEnvelope,
  CheckinResultEventData,
  LiveAttendanceUpdateEvent,
  LiveRosterItem,
} from '../types/attendance-realtime.types';

export const JOB_EVENT_TIMEOUT_MS = 45_000;
export const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * AttendanceRealtimeService — SSE fan-out hub. Subscribes to the Redis
 * realtime channel once and routes envelopes to per-job and per-session
 * SSE subscribers local to this API instance.
 */
@Injectable()
export class AttendanceRealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AttendanceRealtimeService.name);
  private readonly jobSubscribers = new Map<string, Set<Subject<MessageEvent>>>();
  private readonly sessionSubscribers = new Map<string, Set<Subject<MessageEvent>>>();
  private unsubscribeChannel: (() => void) | null = null;

  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
    private readonly attendanceService: AttendanceService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.unsubscribeChannel = await this.redis.subscribe(ATTENDANCE_EVENTS_CHANNEL, (message) => {
      this.handleChannelMessage(message);
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.unsubscribeChannel?.();
  }

  private handleChannelMessage(message: string): void {
    void (async () => {
      let envelope: AttendanceRealtimeEnvelope;
      try {
        const parsed = JSON.parse(message) as AttendanceRealtimeEnvelope;
        if (parsed.eventType !== 'attendance-update' || parsed.version !== 1) return;
        envelope = parsed;
      } catch {
        return;
      }
      this.dispatchToJobSubscribers(envelope);
      await this.dispatchToSessionSubscribers(envelope);
    })();
  }

  jobEvents(jobId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const subject = new ReplaySubject<MessageEvent>(1);
      const set = this.jobSubscribers.get(jobId) ?? new Set<Subject<MessageEvent>>();
      set.add(subject);
      this.jobSubscribers.set(jobId, set);

      const timeout = timer(JOB_EVENT_TIMEOUT_MS).subscribe(() => subscriber.complete());
      subscriber.add(() => {
        timeout.unsubscribe();
        set.delete(subject);
        if (set.size === 0) this.jobSubscribers.delete(jobId);
      });

      void this.attendanceService.getJobStatus(jobId).then(
        (state) => {
          subscriber.next({ type: 'checkin-result', data: state });
          if (state.status === 'processing') {
            subscriber.add(subject.subscribe(subscriber));
          } else {
            subscriber.complete();
          }
        },
        () => {
          subscriber.next({
            type: 'checkin-result',
            data: { jobId, status: 'failed', failureReason: 'JOB_NOT_FOUND' },
          });
          subscriber.complete();
        },
      );
    });
  }

  sessionEvents(sessionId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const subject = new ReplaySubject<MessageEvent>(1);
      const set = this.sessionSubscribers.get(sessionId) ?? new Set<Subject<MessageEvent>>();
      set.add(subject);
      this.sessionSubscribers.set(sessionId, set);

      subscriber.add(subject.subscribe(subscriber));
      subscriber.add(
        timer(HEARTBEAT_INTERVAL_MS, HEARTBEAT_INTERVAL_MS).subscribe(() => {
          subscriber.next({ type: 'ping', data: new Date().toISOString() });
        }),
      );
      subscriber.add(() => {
        set.delete(subject);
        if (set.size === 0) this.sessionSubscribers.delete(sessionId);
      });

      void this.loadRoster(sessionId).then(
        (roster) => subscriber.next({ type: 'snapshot', data: roster }),
        (err) => subscriber.error(err),
      );
    });
  }

  async assertLecturerOwnsSession(sessionId: string, lecturerId: string): Promise<void> {
    const session = await this.prisma.classSession.findFirst({
      where: { sessionId, schedule: { section: { lecturerId } } },
      select: { sessionId: true },
    });
    if (!session) {
      throw new ForbiddenException(`Lecturer does not teach session ${sessionId}`);
    }
  }

  private dispatchToJobSubscribers(envelope: AttendanceRealtimeEnvelope): void {
    const set = this.jobSubscribers.get(envelope.jobId);
    if (!set || set.size === 0) return;
    const event: MessageEvent = {
      type: 'checkin-result',
      data: this.toCheckinResultEvent(envelope),
    };
    for (const subject of set) {
      subject.next(event);
      subject.complete();
    }
  }

  private async dispatchToSessionSubscribers(envelope: AttendanceRealtimeEnvelope): Promise<void> {
    const set = this.sessionSubscribers.get(envelope.sessionId);
    if (!set || set.size === 0) return;
    const identity = await this.prisma.enrollment.findFirst({
      where: {
        studentId: envelope.studentId,
        section: {
          sectionSchedules: { some: { classSessions: { some: { sessionId: envelope.sessionId } } } },
        },
      },
      select: {
        enrollmentId: true,
        student: { select: { fullName: true, username: true } },
      },
    });
    if (!identity) return;
    const event: MessageEvent = {
      type: 'attendance-update',
      data: {
        sessionId: envelope.sessionId,
        attendanceId: envelope.attendanceId,
        enrollmentId: identity.enrollmentId,
        studentId: envelope.studentId,
        fullName: identity.student.fullName,
        username: identity.student.username,
        status: envelope.status === 'present' ? 'present' : 'absent',
        failureReason: envelope.failureReason,
        checkedInAt: envelope.checkedInAt,
        checkInMethod: envelope.checkInMethod,
      } satisfies LiveAttendanceUpdateEvent,
    };
    for (const subject of set) {
      subject.next(event);
    }
  }

  private toCheckinResultEvent(envelope: AttendanceRealtimeEnvelope): CheckinResultEventData {
    const status =
      envelope.status === 'present' ? 'present' : envelope.status === 'failed' ? 'failed' : 'absent';
    return {
      jobId: envelope.jobId,
      status,
      attendanceStatus: envelope.status === 'pending' ? 'pending' : undefined,
      failureReason: envelope.failureReason,
      attendanceId: envelope.attendanceId || undefined,
    };
  }

  private async loadRoster(sessionId: string): Promise<LiveRosterItem[]> {
    const session = await this.prisma.classSession.findUnique({
      where: { sessionId },
      select: { schedule: { select: { sectionId: true } } },
    });
    if (!session) {
      throw new NotFoundException(`Class session ${sessionId} not found`);
    }
    const enrollments = await this.prisma.enrollment.findMany({
      where: { sectionId: session.schedule.sectionId },
      select: {
        enrollmentId: true,
        student: { select: { userId: true, fullName: true, username: true } },
        attendances: {
          where: { sessionId },
          orderBy: { updatedAt: 'desc' },
          take: 1,
          select: { status: true, checkedInAt: true, checkInMethod: true, note: true },
        },
      },
    });
    return enrollments.map((e) => ({
      enrollmentId: e.enrollmentId,
      studentId: e.student.userId,
      fullName: e.student.fullName,
      username: e.student.username,
      status: e.attendances[0]?.status ?? 'pending',
      checkedInAt: e.attendances[0]?.checkedInAt?.toISOString() ?? undefined,
      checkInMethod: e.attendances[0]?.checkInMethod ?? undefined,
      note: e.attendances[0]?.note ?? undefined,
    }));
  }
}
```

Note on `subscriber.add(subject.subscribe(subscriber))`: `subject.subscribe(subscriber)` returns a `Subscription` that forwards all emissions to the SSE subscriber; adding it to the subscriber's teardown ensures cleanup on disconnect. `subscriber.add(() => {...})` accepts teardown functions.

- [ ] **Step 4: Run tests to verify they pass**

Run in `backend/`: `npx jest src/attendance/live/attendance-realtime.service.spec.ts`
Expected: PASS (8 tests). The timeout test intentionally waits 45s.

- [ ] **Step 5: Register the hub provider**

In `backend/src/attendance/attendance.module.ts`, add `AttendanceRealtimeService`:

```ts
import { AttendanceRealtimeService } from './live/attendance-realtime.service';
```

```ts
providers: [AttendanceService, AttendanceProcessor, AttendanceEventRelay, AttendanceRealtimeService],
```

- [ ] **Step 6: Run tests + build**

Run in `backend/`: `npm test` then `npm run build`
Expected: all pass; build succeeds.

- [ ] **Step 7: Commit**

```bash
git add backend/src/attendance/live/attendance-realtime.service.ts backend/src/attendance/live/attendance-realtime.service.spec.ts backend/src/attendance/attendance.module.ts
git commit -m "feat(attendance): SSE fan-out hub over Redis pub/sub"
```

---

### Task 5: SSE endpoints + controller ownership

**Files:**
- Modify: `backend/src/attendance/attendance.controller.ts`
- Test: `backend/src/attendance/attendance.controller.spec.ts` (create)

**Interfaces:**
- Consumes: `AttendanceRealtimeService.jobEvents / sessionEvents / assertLecturerOwnsSession` (Task 4).
- Produces: `GET /attendance/jobs/:jobId/events` (student SSE), `GET /attendance/sessions/:sessionId/live` (lecturer SSE). Existing endpoints unchanged.

- [ ] **Step 1: Write the failing test**

Create `backend/src/attendance/attendance.controller.spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { of } from 'rxjs';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { AttendanceRealtimeService } from './live/attendance-realtime.service';

describe('AttendanceController SSE endpoints', () => {
  let controller: AttendanceController;
  let realtime: {
    jobEvents: jest.Mock;
    sessionEvents: jest.Mock;
    assertLecturerOwnsSession: jest.Mock;
  };

  beforeEach(async () => {
    realtime = {
      jobEvents: jest.fn(() => of({ type: 'checkin-result', data: {} })),
      sessionEvents: jest.fn(() => of({ type: 'snapshot', data: [] })),
      assertLecturerOwnsSession: jest.fn(async () => undefined),
    };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AttendanceController],
      providers: [
        { provide: AttendanceService, useValue: { enqueueCheckIn: jest.fn() } },
        { provide: AttendanceRealtimeService, useValue: realtime },
      ],
    }).compile();
    controller = module.get(AttendanceController);
  });

  it('allows a student to stream only their own job', async () => {
    const stream = await controller.jobEvents('stu-1-sess-1', { user: { sub: 'stu-1' } } as any);
    expect(realtime.jobEvents).toHaveBeenCalledWith('stu-1-sess-1');
    expect(stream).toBeDefined();
  });

  it('forbids a student streaming another student job', () => {
    expect(() => controller.jobEvents('stu-2-sess-1', { user: { sub: 'stu-1' } } as any)).toThrow(
      ForbiddenException,
    );
  });

  it('checks lecturer ownership before opening a session stream', async () => {
    await controller.sessionLive('sess-1', { user: { sub: 'lec-1' } } as any);
    expect(realtime.assertLecturerOwnsSession).toHaveBeenCalledWith('sess-1', 'lec-1');
    expect(realtime.sessionEvents).toHaveBeenCalledWith('sess-1');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run in `backend/`: `npx jest src/attendance/attendance.controller.spec.ts`
Expected: FAIL — SSE handlers missing.

- [ ] **Step 3: Add the SSE endpoints**

Modify `backend/src/attendance/attendance.controller.ts`:

Imports:

```ts
import { Controller, Get, Body, HttpCode, HttpStatus, Param, Post, Req, Sse, MessageEvent, ForbiddenException } from '@nestjs/common';
import { Observable } from 'rxjs';
import { AttendanceRealtimeService } from './live/attendance-realtime.service';
```

Constructor injection:

```ts
constructor(
  private readonly attendanceService: AttendanceService,
  private readonly realtime: AttendanceRealtimeService,
) {}
```

New handlers (append inside the class):

```ts
  /**
   * Student SSE — push the check-in job result as soon as the worker finishes.
   * The stream auto-closes at 45s (server-side) or on the terminal result.
   *
   * GET /attendance/jobs/:jobId/events
   */
  @Sse('jobs/:jobId/events')
  @Roles('student')
  jobEvents(@Param('jobId') jobId: string, @Req() req: Request): Observable<MessageEvent> {
    const studentId = req.user!.sub;
    if (!jobId.startsWith(`${studentId}-`)) {
      throw new ForbiddenException('Not authorized for this job');
    }
    return this.realtime.jobEvents(jobId);
  }

  /**
   * Lecturer SSE — live roster snapshot + per-check-in updates for a session
   * the lecturer teaches. Emits { type: 'snapshot', data: roster[] } on connect,
   * then { type: 'attendance-update', data: {...} } as check-ins complete.
   *
   * GET /attendance/sessions/:sessionId/live
   */
  @Sse('sessions/:sessionId/live')
  @Roles('lecturer')
  async sessionLive(
    @Param('sessionId') sessionId: string,
    @Req() req: Request,
  ): Promise<Observable<MessageEvent>> {
    await this.realtime.assertLecturerOwnsSession(sessionId, req.user!.sub);
    return this.realtime.sessionEvents(sessionId);
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run in `backend/`: `npx jest src/attendance/attendance.controller.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Run the full backend verification**

Run in `backend/`: `npm test && npm run lint && npm run build`
Expected: all pass. (`npm run lint` runs eslint with `--fix`.)

- [ ] **Step 6: Manual smoke test (needs live Redis + Postgres)**

With `docker compose up -d` from `backend/docker/` and the DB seeded:

```bash
# Start backend
npm run start:dev
```

In a second shell, login as the seeded student and open the SSE stream:

```bash
# login (seeded: admin / SeedPass@2025 — get a real student token via the app UI or auth endpoint)
# then, with a valid session cookie:
curl -N http://localhost:3001/attendance/jobs/<studentId>-<sessionId>/events \
  -H "Cookie: access_token=<token>"
```

Expected: a `checkin-result` event appears after the job completes; a `: ping` frame arrives every 25s for long streams.

- [ ] **Step 7: Commit**

```bash
git add backend/src/attendance/attendance.controller.ts backend/src/attendance/attendance.controller.spec.ts
git commit -m "feat(attendance): add SSE endpoints for student result and lecturer session feed"
```

---

### Task 6: Frontend realtime service

**Files:**
- Create: `frontend/src/lib/realtime/event-source.ts`

**Interfaces:**
- Produces: `createEventSource(path, options): () => void` where options = `{ withCredentials?: boolean; types: string[]; onOpen?(): void; onClose?(): void; onEvent(msg: { type: string; data: unknown }): void }`. Consumed by Tasks 7 and 8.

- [ ] **Step 1: Create the event-source helper**

Create `frontend/src/lib/realtime/event-source.ts`:

```ts
export interface RealtimeMessage {
  type: string;
  data: unknown;
}

export interface CreateEventSourceOptions {
  withCredentials?: boolean;
  /** SSE event names to listen to (e.g. ['checkin-result']). */
  types: string[];
  onOpen?: () => void;
  onClose?: () => void;
  onEvent: (message: RealtimeMessage) => void;
}

/**
 * Thin wrapper over the native EventSource. Auto-reconnects (native behavior),
 * parses JSON data payloads, and routes named SSE events to onEvent.
 * Returns a close() function.
 */
export function createEventSource(
  path: string,
  options: CreateEventSourceOptions,
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }
  const base = process.env.NEXT_PUBLIC_API_URL || '';
  const es = new EventSource(`${base}${path}`, {
    withCredentials: options.withCredentials ?? true,
  });

  const parse = (raw: string): unknown => {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  };

  const emit = (type: string) => (e: MessageEvent<string>) =>
    options.onEvent({ type, data: parse(e.data) });

  es.onopen = () => options.onOpen?.();
  es.onerror = () => {
    // Native EventSource auto-reconnects; onClose fires only when closed.
  };
  for (const type of options.types) {
    es.addEventListener(type, emit(type) as EventListener);
  }

  return () => {
    es.close();
    options.onClose?.();
  };
}
```

- [ ] **Step 2: Lint + build**

Run in `frontend/`: `npm run lint && npm run build`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/realtime/event-source.ts
git commit -m "feat(frontend): add EventSource helper with JSON parsing and named-event routing"
```

---

### Task 7: `useCheckinResult` + rewire the student check-in flow

**Files:**
- Create: `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/useCheckinResult.ts`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`

**Interfaces:**
- Consumes: `createEventSource` (Task 6), `apiClient.get` from `@/lib/api-client`, `CheckinResult` type from `../_types`.
- Produces: `useCheckinResult({ jobId, subjectName, enabled, onResult, onTimeout })` (void hook). `useCheckin` (existing export) keeps its public API.

- [ ] **Step 1: Create `useCheckinResult`**

Create `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/useCheckinResult.ts`:

```ts
'use client';

import { useEffect, useRef } from 'react';
import { apiClient } from '@/lib/api-client';
import { createEventSource } from '@/lib/realtime/event-source';
import type { CheckinResult } from '../_types';

const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS = 45_000;
const SSE_FALLBACK_DELAY_MS = 4000;
const MOCK_MODE = process.env.NEXT_PUBLIC_REALTIME_MODE === 'mock';

interface CheckinResultEventData {
  jobId: string;
  status: 'processing' | 'present' | 'absent' | 'failed';
  attendanceStatus?: string;
  failureReason?: string;
  attendanceId?: string;
}

export interface UseCheckinResultOptions {
  jobId: string | null;
  subjectName?: string;
  enabled: boolean;
  onResult: (result: CheckinResult) => void;
  onTimeout?: () => void;
}

/**
 * Delivers the check-in job result: SSE first, existing polling as fallback,
 * and a mock emitter when NEXT_PUBLIC_REALTIME_MODE=mock.
 */
export function useCheckinResult({
  jobId,
  subjectName,
  enabled,
  onResult,
  onTimeout,
}: UseCheckinResultOptions): void {
  const jobIdRef = useRef<string | null>(jobId);
  const startedAtRef = useRef<number>(0);
  jobIdRef.current = jobId;

  useEffect(() => {
    if (!enabled || !jobId) return;
    startedAtRef.current = Date.now();

    const resolve = (data: CheckinResultEventData) => {
      onResult({
        status: data.status,
        failureReason: data.failureReason,
        attendanceId: data.attendanceId,
        subjectName,
        checkedInAt: new Date().toISOString(),
      });
    };

    if (MOCK_MODE) {
      const timer = setTimeout(() => {
        resolve({ jobId, status: 'present' });
      }, 2000);
      return () => clearTimeout(timer);
    }

    let done = false;
    let closed = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let closeSse: (() => void) | null = null;

    const pollOnce = async () => {
      if (closed || done) return;
      if (Date.now() - startedAtRef.current > POLL_TIMEOUT_MS) {
        onTimeout?.();
        return;
      }
      try {
        const res = await apiClient.get<CheckinResultEventData>(
          `/attendance/jobs/${encodeURIComponent(jobId)}/status`,
        );
        if (res.data.status === 'processing') {
          pollTimer = setTimeout(pollOnce, POLL_INTERVAL_MS);
        } else {
          resolve(res.data);
        }
      } catch {
        pollTimer = setTimeout(pollOnce, POLL_INTERVAL_MS);
      }
    };

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setTimeout(pollOnce, POLL_INTERVAL_MS);
    };

    try {
      closeSse = createEventSource(`/attendance/jobs/${encodeURIComponent(jobId)}/events`, {
        types: ['checkin-result'],
        onEvent: ({ type, data }) => {
          if (type === 'checkin-result' && !done) {
            resolve(data as CheckinResultEventData);
          }
        },
        onClose: () => {
          // SSE closed without a result (timeout/error) → fall back to polling
          if (!closed && !done) startPolling();
        },
      });
    } catch {
      startPolling();
    }

    // If SSE produces nothing in 4s, fall back to polling.
    const fallbackTimer = setTimeout(startPolling, SSE_FALLBACK_DELAY_MS);

    return () => {
      closed = true;
      closeSse?.();
      clearTimeout(fallbackTimer);
      if (pollTimer) clearTimeout(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, enabled]);
}
```

- [ ] **Step 2: Rewire `useCheckin`**

Modify `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`:

1. Replace the imports with:

```ts
import { useState, useCallback, useRef } from 'react';
import type { CheckinStep, CheckinResult, GpsData } from '../_types';
import { apiClient } from '@/lib/api-client';
import toast from 'react-hot-toast';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useCheckinResult } from './useCheckinResult';
```

2. Remove the constants and polling refs:

```ts
const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS  = 45_000; // 45s tối đa chờ worker
```

3. Delete `pollTimerRef` and `pollStartRef`, and delete the whole `startPolling` callback.

4. Add jobId state and the realtime hook (inside the component, after the existing state declarations):

```ts
const [jobId, setJobId] = useState<string | null>(null);

useCheckinResult({
  jobId,
  subjectName,
  enabled: jobId !== null,
  onResult: (result) => {
    setCheckinResult(result);
    setCurrentStep('result');
    setIsProcessing(false);
  },
  onTimeout: () => {
    setCheckinResult({ status: 'failed', failureReason: 'TIMEOUT', subjectName });
    setCurrentStep('result');
    setIsProcessing(false);
  },
});
```

5. In `handleFaceCapture`, replace the `startPolling(jobId, capturedSubjectName)` call with:

```ts
setJobId(jobId);
```

6. In `handleRetry`, clear the jobId and remove poll cleanup:

```ts
const handleRetry = useCallback(() => {
  gpsRef.current = null;
  gpsRequestedRef.current = false;
  setJobId(null);
  setCheckinResult(null);
  setIsProcessing(false);
  setCurrentStep('face');
  startSilentGps();
}, [startSilentGps]);
```

Note: `subjectName` must remain as state in `useCheckin` (it is already set in `handleFaceCapture`); the effect in `useCheckinResult` runs once per `jobId` because React batches `setSubjectName` + `setJobId` in the same handler, so the closure captures the correct subject name.

- [ ] **Step 3: Lint + build**

Run in `frontend/`: `npm run lint && npm run build`
Expected: passes. Fix any react-hooks lint errors that surface.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/app/'(mobile)'/student/checkin/'[session_id]'/_hooks/index.ts frontend/src/app/'(mobile)'/student/checkin/'[session_id]'/_hooks/useCheckinResult.ts
git commit -m "feat(frontend): deliver check-in result via SSE with polling fallback"
```

---

### Task 8: `useLiveAttendance` — pluggable lecturer live feed

**Files:**
- Create: `frontend/src/lib/realtime/useLiveAttendance.ts`

**Interfaces:**
- Consumes: `createEventSource` (Task 6).
- Produces: `useLiveAttendance({ sessionId, mockRoster?, enabled? })` returning `{ snapshot, updates, roster, connectionState }`. `roster` is a function returning the merged snapshot+updates. No page consumes it yet (pluggable per design).

- [ ] **Step 1: Create the hook**

Create `frontend/src/lib/realtime/useLiveAttendance.ts`:

```ts
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createEventSource } from './event-source';

const MOCK_MODE = process.env.NEXT_PUBLIC_REALTIME_MODE === 'mock';

export interface LiveRosterItem {
  enrollmentId: string;
  studentId: string;
  fullName: string;
  username: string;
  status: string;
  checkedInAt?: string;
  checkInMethod?: string;
  note?: string;
}

export interface LiveAttendanceUpdate extends LiveRosterItem {
  sessionId: string;
  attendanceId: string;
  failureReason?: string;
}

export type LiveConnectionState = 'connecting' | 'open' | 'closed' | 'mock';

export interface UseLiveAttendanceOptions {
  sessionId: string | null;
  mockRoster?: LiveRosterItem[];
  enabled?: boolean;
}

/**
 * Live lecturer feed for a class session. Connects to
 * GET /attendance/sessions/:sessionId/live (SSE) and merges the initial
 * roster snapshot with subsequent attendance-update events. When
 * NEXT_PUBLIC_REALTIME_MODE=mock, renders from mockRoster + a timed update
 * so UI work can proceed before the backend is wired in.
 */
export function useLiveAttendance({
  sessionId,
  mockRoster,
  enabled = true,
}: UseLiveAttendanceOptions) {
  const mockRosterRef = useRef<LiveRosterItem[]>(mockRoster ?? []);
  mockRosterRef.current = mockRoster ?? [];

  const [snapshot, setSnapshot] = useState<LiveRosterItem[]>([]);
  const [updates, setUpdates] = useState<LiveAttendanceUpdate[]>([]);
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('closed');

  useEffect(() => {
    if (!enabled || !sessionId) {
      setConnectionState('closed');
      return;
    }

    if (MOCK_MODE) {
      setSnapshot(mockRosterRef.current);
      setConnectionState('mock');
      const timer = setTimeout(() => {
        const first = mockRosterRef.current[0];
        if (!first) return;
        setUpdates((prev) => [
          ...prev,
          {
            sessionId,
            attendanceId: 'mock-attendance',
            enrollmentId: first.enrollmentId,
            studentId: first.studentId,
            fullName: first.fullName,
            username: first.username,
            status: 'present',
            checkedInAt: new Date().toISOString(),
          },
        ]);
      }, 3000);
      return () => clearTimeout(timer);
    }

    setConnectionState('connecting');
    const close = createEventSource(
      `/attendance/sessions/${encodeURIComponent(sessionId)}/live`,
      {
        types: ['snapshot', 'attendance-update'],
        onEvent: ({ type, data }) => {
          if (type === 'snapshot') {
            setSnapshot(data as LiveRosterItem[]);
            setConnectionState('open');
          } else if (type === 'attendance-update') {
            setUpdates((prev) => [...prev, data as LiveAttendanceUpdate]);
          }
        },
        onClose: () => setConnectionState('closed'),
      },
    );
    return close;
  }, [sessionId, enabled]);

  const roster = useCallback(() => {
    const map = new Map(snapshot.map((r) => [r.enrollmentId, r]));
    for (const u of updates) map.set(u.enrollmentId, u);
    return [...map.values()];
  }, [snapshot, updates]);

  return { snapshot, updates, roster, connectionState };
}
```

- [ ] **Step 2: Lint + build**

Run in `frontend/`: `npm run lint && npm run build`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/realtime/useLiveAttendance.ts
git commit -m "feat(frontend): add pluggable useLiveAttendance hook with mock fallback"
```

---

### Task 9: Full verification pass

**Files:** none (verification only).

- [ ] **Step 1: Backend verification**

Run in `backend/`:
```bash
npm test && npm run lint && npm run build
```
Expected: all unit suites pass (including the new redis, relay, hub, and controller specs), eslint clean, build succeeds.

- [ ] **Step 2: Frontend verification**

Run in `frontend/`:
```bash
npm run lint && npm run build
```
Expected: passes.

- [ ] **Step 3: Manual end-to-end smoke test**

With Postgres + Redis running (`docker compose up -d` from `backend/docker/`), seed data applied, and the AI service optional (face layer can be toggled off per session):

1. Start backend: `npm run start:dev` (backend/) and frontend: `npm run dev` (frontend/).
2. Log in as a student; open the check-in page; capture a face → verify the result appears via SSE (no 1.5s polling in Network tab — a single SSE connection should be visible).
3. Set `NEXT_PUBLIC_REALTIME_MODE=mock` in `frontend/.env.local`, restart, verify the mock result path renders.
4. Log in as a lecturer and open `GET /attendance/sessions/<sessionId>/live` (via curl with cookies) for a session they own → snapshot + updates; for a session of another lecturer → 403.

- [ ] **Step 4: Update AGENTS.md (optional)**

Add one line under the backend architecture section:

```markdown
- Realtime check-in results use SSE over Redis pub/sub: `AttendanceEventRelay` publishes BullMQ outcomes to channel `smart-attendance:attendance:events`; `AttendanceRealtimeService` fans out to `GET /attendance/jobs/:jobId/events` (student) and `GET /attendance/sessions/:sessionId/live` (lecturer). Existing `GET /attendance/jobs/:jobId/status` stays as the student polling fallback.
```

Commit: `git add AGENTS.md && git commit -m "docs: document realtime attendance SSE architecture"`
