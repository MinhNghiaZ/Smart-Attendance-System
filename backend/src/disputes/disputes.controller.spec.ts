import { DisputesController } from './disputes.controller';

describe('DisputesController', () => {
  let controller: DisputesController;
  let mockDisputesService: any;

  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';
  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const DISPUTE_ID = '01950000-0000-7000-8000-000000000200';
  const ATTENDANCE_ID = '01950000-0000-7000-8000-000000000100';

  beforeEach(() => {
    mockDisputesService = {
      findAll: jest.fn().mockResolvedValue({ data: [], meta: {} }),
      createDispute: jest.fn().mockResolvedValue({ id: DISPUTE_ID }),
      resolveDispute: jest
        .fn()
        .mockResolvedValue({ id: DISPUTE_ID, status: 'approved' }),
    };
    controller = new DisputesController(mockDisputesService);
  });

  it('GET /disputes should forward query and actor identity from JWT', async () => {
    const req = { user: { sub: LECTURER_ID, role: 'lecturer' } } as any;
    await controller.findAll(2, 25, 'pending', req);

    expect(mockDisputesService.findAll).toHaveBeenCalledWith(
      { page: 2, limit: 25, status: 'pending' },
      LECTURER_ID,
      'lecturer',
    );
  });

  it('POST /disputes should forward body and studentId from JWT', async () => {
    const req = { user: { sub: STUDENT_ID, role: 'student' } } as any;
    const body = {
      attendanceId: ATTENDANCE_ID,
      reason: 'Wi-Fi error',
      evidenceImagePath: '/tmp/ev.jpg',
    };

    const res = await controller.create(body, req);
    expect(res).toEqual({ id: DISPUTE_ID });
    expect(mockDisputesService.createDispute).toHaveBeenCalledWith(
      body,
      STUDENT_ID,
    );
  });

  it('PATCH /disputes/:id should forward id, body, actorId and actorRole', async () => {
    const req = { user: { sub: LECTURER_ID, role: 'lecturer' } } as any;
    const body = { status: 'approved', lecturerNote: 'OK' };

    const res = await controller.resolve(DISPUTE_ID, body, req);
    expect(res).toEqual({ id: DISPUTE_ID, status: 'approved' });
    expect(mockDisputesService.resolveDispute).toHaveBeenCalledWith(
      DISPUTE_ID,
      body,
      LECTURER_ID,
      'lecturer',
    );
  });
});
