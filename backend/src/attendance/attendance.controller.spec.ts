import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { of } from 'rxjs';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { AttendanceRealtimeService } from './live/attendance-realtime.service';

describe('AttendanceController SSE endpoints', () => {
  let controller: AttendanceController;
  let service: any;
  let realtime: {
    jobEvents: jest.Mock;
    sessionEvents: jest.Mock;
    assertLecturerOwnsSession: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      enqueueCheckIn: jest.fn(),
      getPendingFaceReviews: jest.fn(),
      approveFaceReview: jest.fn(),
      rejectFaceReview: jest.fn(),
    };
    realtime = {
      jobEvents: jest.fn(() => of({ type: 'checkin-result', data: {} })),
      sessionEvents: jest.fn(() => of({ type: 'snapshot', data: [] })),
      assertLecturerOwnsSession: jest.fn(async () => undefined),
    };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AttendanceController],
      providers: [
        { provide: AttendanceService, useValue: service },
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

  describe('Face review endpoints', () => {
    const mockLecturerReq = {
      user: { sub: '018f0000-0000-7000-8000-000000000001', role: 'lecturer' },
    } as any;
    const sessionId = '018f0000-0000-7000-8000-000000000002';
    const attendanceId = '018f0000-0000-7000-8000-000000000004';

    it('should return pending face reviews for session', async () => {
      service.getPendingFaceReviews.mockResolvedValue([
        {
          attendanceId,
          studentId: 'stu-1',
          studentName: 'Nguyen Van A',
          mssv: 'SV01',
          capturedAt: '2026-11-11T10:00:00Z',
          status: 'present',
          note: '[AUTO] PENDING_FACE_REVIEW',
        },
      ]);

      const result = await controller.getPendingFaceReviews(
        sessionId,
        mockLecturerReq,
      );
      expect(result).toHaveLength(1);
      expect(service.getPendingFaceReviews).toHaveBeenCalledWith(
        sessionId,
        '018f0000-0000-7000-8000-000000000001',
        'lecturer',
      );
    });

    it('should approve face review and return success', async () => {
      service.approveFaceReview.mockResolvedValue({
        success: true,
        message: 'Approved',
        attendanceId,
        newStatus: 'present',
      });

      const result = await controller.approveFaceReview(
        sessionId,
        attendanceId,
        mockLecturerReq,
      );
      expect(result.success).toBe(true);
      expect(service.approveFaceReview).toHaveBeenCalledWith(
        sessionId,
        attendanceId,
        '018f0000-0000-7000-8000-000000000001',
        'lecturer',
      );
    });

    it('should reject face review and return new absent status', async () => {
      service.rejectFaceReview.mockResolvedValue({
        success: true,
        message: 'Rejected',
        attendanceId,
        newStatus: 'absent',
      });

      const result = await controller.rejectFaceReview(
        sessionId,
        attendanceId,
        mockLecturerReq,
      );
      expect(result.newStatus).toBe('absent');
      expect(service.rejectFaceReview).toHaveBeenCalledWith(
        sessionId,
        attendanceId,
        '018f0000-0000-7000-8000-000000000001',
        'lecturer',
      );
    });
  });
});
