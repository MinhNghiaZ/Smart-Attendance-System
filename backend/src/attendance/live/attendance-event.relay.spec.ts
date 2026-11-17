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
      data: {
        studentId: 'stu-1',
        sessionId: 'sess-1',
        checkInMethod: 'SELF_CHECKIN',
      },
      returnvalue: { attendanceId: 'att-1', status: 'present' },
    });

  it('preserves layer outcomes in the Redis event', async () => {
    const verificationSummary = {
      passedSteps: 1,
      totalSteps: 3,
      layers: { network: 'passed', gps: 'warning', face: 'failed' },
      faceStatus: 'failed',
      faceSimilarity: null,
      gpsReason: 'OUT_OF_RANGE',
      failureReason: 'LOW_SIMILARITY',
    };
    queue.getJob.mockResolvedValue({
      name: 'submit-attendance',
      data: { studentId: 's', sessionId: 'c' },
      returnvalue: {
        attendanceId: 'a',
        status: 'pending',
        verificationSummary,
      },
    });
    await relay.onCompleted({ jobId: 'j' });
    expect(JSON.parse(publish.mock.calls[0][1]).verificationSummary).toEqual(
      verificationSummary,
    );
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
      returnvalue: {
        attendanceId: 'att-1',
        status: 'pending',
        failureReason: 'IP_NOT_ALLOWED',
      },
    });
    await relay['onCompleted']({ jobId: 'stu-1-sess-1' });
    const envelope = JSON.parse(
      publish.mock.calls[0][1],
    ) as AttendanceRealtimeEnvelope;
    expect(envelope.status).toBe('pending');
    expect(envelope.failureReason).toBe('IP_NOT_ALLOWED');
  });

  it('publishes a failed envelope on job failure', async () => {
    queue.getJob.mockResolvedValue({
      name: 'submit-attendance',
      data: { studentId: 'stu-1', sessionId: 'sess-1' },
    });
    await relay['onFailed']({
      jobId: 'stu-1-sess-1',
      failedReason: 'AI_TIMEOUT',
    });
    const envelope = JSON.parse(
      publish.mock.calls[0][1],
    ) as AttendanceRealtimeEnvelope;
    expect(envelope.status).toBe('failed');
    expect(envelope.failureReason).toBe('AI_TIMEOUT');
  });

  it('skips silently when the job is missing or not an attendance job', async () => {
    queue.getJob.mockResolvedValue(null);
    await relay['onCompleted']({ jobId: 'stu-1-sess-1' });
    expect(publish).not.toHaveBeenCalled();
  });
});
