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
    const stream = await controller.jobEvents('stu-1-sess-1', {
      user: { sub: 'stu-1' },
    } as any);
    expect(realtime.jobEvents).toHaveBeenCalledWith('stu-1-sess-1');
    expect(stream).toBeDefined();
  });

  it('forbids a student streaming another student job', () => {
    expect(() =>
      controller.jobEvents('stu-2-sess-1', { user: { sub: 'stu-1' } } as any),
    ).toThrow(ForbiddenException);
  });

  it('checks lecturer ownership before opening a session stream', async () => {
    await controller.sessionLive('sess-1', { user: { sub: 'lec-1' } } as any);
    expect(realtime.assertLecturerOwnsSession).toHaveBeenCalledWith(
      'sess-1',
      'lec-1',
    );
    expect(realtime.sessionEvents).toHaveBeenCalledWith('sess-1');
  });
});
