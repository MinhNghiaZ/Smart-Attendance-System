import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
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
    subscribe: jest.fn(
      async (_channel: string, handler: (m: string) => void) => {
        channelHandler = handler;
        return () => {
          channelHandler = null;
        };
      },
    ),
  } as any;

  const collect = (source: any, count = Infinity) => {
    const events: any[] = [];
    return new Promise<any[]>((resolve, reject) => {
      const sub = source.subscribe({
        next: (e: any) => {
          events.push(e);
          if (events.length >= count) {
            sub.unsubscribe();
            resolve(events);
          }
        },
        error: (err: unknown) => {
          sub.unsubscribe();
          reject(err);
        },
        complete: () => {
          sub.unsubscribe();
          resolve(events);
        },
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
    expect(redis.subscribe).toHaveBeenCalledWith(
      ATTENDANCE_EVENTS_CHANNEL,
      expect.any(Function),
    );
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
    getJobStatus.mockResolvedValue({
      jobId: 'stu-1-sess-1',
      status: 'present',
      attendanceId: 'att-1',
    });
    const events = await collect(service.jobEvents('stu-1-sess-1'));
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('checkin-result');
    expect(events[0].data.status).toBe('present');
  });

  it('relays a live checkin-result event for a processing job', async () => {
    getJobStatus.mockResolvedValue({
      jobId: 'stu-1-sess-1',
      status: 'processing',
    });
    const pending = collect(service.jobEvents('stu-1-sess-1'), 1);
    await new Promise((r) => setTimeout(r, 10));
    const verificationSummary = {
      passedSteps: 1,
      totalSteps: 3,
      layers: { network: 'passed', gps: 'warning', face: 'failed' },
      faceStatus: 'failed',
      faceSimilarity: null,
      gpsReason: 'OUT_OF_RANGE',
      failureReason: 'LOW_SIMILARITY',
    } as const;
    emitEnvelope({ verificationSummary });
    const events = await pending;
    expect(events[0].data.verificationSummary).toEqual(verificationSummary);
    expect(events[0].data).toMatchObject({
      jobId: 'stu-1-sess-1',
      status: 'present',
    });
  });

  it('completes a job stream with failed after the 45s timeout', async () => {
    getJobStatus.mockResolvedValue({
      jobId: 'stu-1-sess-1',
      status: 'processing',
    });
    const events = await collect(service.jobEvents('stu-1-sess-1'));
    expect(events).toEqual([]);
  }, 46_000);

  it('maps a pending envelope to absent for the student', async () => {
    getJobStatus.mockResolvedValue({
      jobId: 'stu-1-sess-1',
      status: 'processing',
    });
    const pending = collect(service.jobEvents('stu-1-sess-1'), 1);
    await new Promise((r) => setTimeout(r, 10));
    emitEnvelope({ status: 'pending', failureReason: 'IP_NOT_ALLOWED' });
    const events = await pending;
    expect(events[0].data.status).toBe('absent');
    expect(events[0].data.failureReason).toBe('IP_NOT_ALLOWED');
  });

  it('ignores malformed and version-mismatched envelopes', async () => {
    getJobStatus.mockResolvedValue({
      jobId: 'stu-1-sess-1',
      status: 'processing',
    });
    const pending = collect(service.jobEvents('stu-1-sess-1'), 1);
    await new Promise((r) => setTimeout(r, 10));
    channelHandler?.('not-json');
    channelHandler?.(
      JSON.stringify({ eventType: 'attendance-update', version: 99 }),
    );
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
        student: {
          userId: 'stu-1',
          fullName: 'Nguyen Van A',
          username: 'stu_a',
        },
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
    expect(events[0].data[0]).toMatchObject({
      enrollmentId: 'e-1',
      fullName: 'Nguyen Van A',
    });
    expect(events[1].type).toBe('attendance-update');
    expect(events[1].data).toMatchObject({
      sessionId: 'sess-1',
      enrollmentId: 'e-1',
      fullName: 'Nguyen Van A',
      status: 'present',
    });
  });

  it.each(['present', 'late', 'absent', 'excused'])(
    'keeps manual %s status and historical tags without reopening face review',
    async (status) => {
      prisma.classSession.findUnique.mockResolvedValue({
        schedule: { sectionId: 'sec-1' },
      });
      prisma.enrollment.findMany.mockResolvedValue([]);
      prisma.enrollment.findFirst.mockResolvedValue({
        enrollmentId: 'e-1',
        student: { fullName: 'Student', username: 'stu_a' },
      });
      const events: any[] = [];
      const subscription = service
        .sessionEvents('sess-1')
        .subscribe((event) => events.push(event));
      await new Promise((resolve) => setTimeout(resolve, 10));
      emitEnvelope({
        status,
        checkInMethod: 'MANUAL',
        note: 'MASK_DETECTED | CHECKIN_EXPIRED | PENDING_FACE_REVIEW',
      });
      await new Promise((resolve) => setTimeout(resolve, 10));
      subscription.unsubscribe();
      expect(events.map((event) => event.type)).toEqual([
        'snapshot',
        'attendance-update',
      ]);
      expect(events[1].data).toMatchObject({
        status,
        note: 'MASK_DETECTED | CHECKIN_EXPIRED | PENDING_FACE_REVIEW',
      });
    },
  );

  it('rejects a session the lecturer does not teach', async () => {
    prisma.classSession.findFirst.mockResolvedValue(null);
    await expect(
      service.assertLecturerOwnsSession('sess-1', 'lec-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
