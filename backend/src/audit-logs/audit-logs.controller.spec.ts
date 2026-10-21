import { AuditLogsController } from './audit-logs.controller';

describe('AuditLogsController', () => {
  let controller: AuditLogsController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      getAuditLogs: jest.fn().mockResolvedValue({
        data: [],
        summary: {
          total: 0,
          attendanceCount: 0,
          aiCheckInCount: 0,
          manualCount: 0,
          failedCount: 0,
          byRole: { admin: 0, lecturer: 0, student: 0 },
        },
        meta: { total: 0, page: 1, limit: 20, totalPages: 1 },
      }),
    };
    controller = new AuditLogsController(mockService);
  });

  it('GET /audit-logs should delegate query parameters to AuditLogsService', async () => {
    const query = { page: 1, limit: 20, role: 'student' as const };
    const result = await controller.getAuditLogs(query);
    expect(mockService.getAuditLogs).toHaveBeenCalledWith(query);
    expect(result.meta.page).toBe(1);
  });
});
