import { AuditLogsService } from './audit-logs.service';

describe('AuditLogsService', () => {
  let service: AuditLogsService;
  let mockPrisma: any;

  const ADMIN_ID = '01950000-0000-7000-8000-000000000099';
  const LECTURER_ID = '01950000-0000-7000-8000-000000000010';
  const STUDENT_ID = '01950000-0000-7000-8000-000000000001';

  const makeActor = (id: string, username: string, roleName: string) => ({
    userId: id,
    username,
    fullName: `${username} Full`,
    email: `${username}@eiu.edu.vn`,
    role: { roleName },
  });

  beforeEach(() => {
    mockPrisma = {
      auditLog: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      attendance: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    service = new AuditLogsService(mockPrisma);
  });

  describe('getAuditLogs — action mapping, device/IP formatting & enrichment', () => {
    it('should map all major auditLog actionTypes, categories, methods, IP & User-Agent strings', async () => {
      const baseTime = new Date('2026-10-20T08:00:00.000Z');
      const actionTypesToTest = [
        {
          actionType: 'ATTENDANCE_CHECKIN',
          status: 'success',
          payloadDetails: {
            attendanceId: 'att-1',
            confidence: 0.96,
            attendanceStatus: 'present',
            ip: '::ffff:192.168.1.50',
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/605.1',
          },
        },
        {
          actionType: 'ATTENDANCE_CHECKIN',
          status: 'failed',
          failureReason: 'LOCATION_REJECTED',
          payloadDetails: {
            confidence: 0.4,
            deviceInfo: 'Mobile / PWA Check-in v1.0',
          },
        },
        {
          actionType: 'ATTENDANCE_OVERRIDE',
          status: 'success',
          payloadDetails: {
            previousStatus: 'absent',
            newStatus: 'present',
            reason: 'Có giấy phép',
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/120.0',
          },
        },
        {
          actionType: 'ATTENDANCE_BATCH_OVERRIDE',
          status: 'success',
          payloadDetails: {
            overriddenCount: 5,
            userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/120.0',
          },
        },
        {
          actionType: 'SESSION_CONTROLS_UPDATE',
          status: 'success',
          payloadDetails: {
            newControls: {
              faceValidationEnabled: true,
              gpsValidationEnabled: false,
              networkValidationEnabled: true,
            },
            userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0',
          },
        },
        { actionType: 'SESSION_START', status: 'success', payloadDetails: {} },
        {
          actionType: 'SESSION_RESCHEDULE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'SESSION_CANCEL',
          status: 'success',
          payloadDetails: { reason: 'Nghỉ lễ' },
        },
        {
          actionType: 'SESSION_MAKEUP_CREATE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'BIOMETRIC_REGISTER',
          status: 'success',
          payloadDetails: { livenessScore: 0.99 },
        },
        {
          actionType: 'BIOMETRIC_DELETE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'AUTH_LOGIN',
          status: 'success',
          payloadDetails: { loginMethod: 'GOOGLE' },
        },
        {
          actionType: 'AUTH_LOGIN',
          status: 'failure',
          failureReason: 'INVALID_CREDENTIALS',
          payloadDetails: {},
        },
        { actionType: 'AUTH_LOGOUT', status: 'success', payloadDetails: {} },
        {
          actionType: 'PASSWORD_CHANGE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'PASSWORD_RESET',
          status: 'success',
          payloadDetails: { targetUserId: STUDENT_ID },
        },
        {
          actionType: 'USER_CREATE',
          status: 'success',
          payloadDetails: { username: 'new_user', roleName: 'student' },
        },
        {
          actionType: 'USER_UPDATE',
          status: 'success',
          payloadDetails: { updatedFields: ['fullName', 'email'] },
        },
        {
          actionType: 'USER_DEACTIVATE',
          status: 'success',
          payloadDetails: { targetUserId: STUDENT_ID },
        },
        {
          actionType: 'USER_REACTIVATE',
          status: 'success',
          payloadDetails: { targetUserId: STUDENT_ID },
        },
        {
          actionType: 'USER_DELETE',
          status: 'success',
          payloadDetails: { username: 'old_user', roleName: 'student' },
        },
        {
          actionType: 'CLASS_SECTION_CREATE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'CLASS_SECTION_UPDATE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'CLASS_SECTION_DELETE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'ENROLLMENT_BATCH_ADD',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'ENROLLMENT_REMOVE',
          status: 'success',
          payloadDetails: {},
        },
        { actionType: 'ROOM_CREATE', status: 'success', payloadDetails: {} },
        { actionType: 'ROOM_UPDATE', status: 'success', payloadDetails: {} },
        { actionType: 'ROOM_DELETE', status: 'success', payloadDetails: {} },
        {
          actionType: 'NETWORK_CREATE',
          status: 'success',
          payloadDetails: { networkName: 'EIU-WiFi' },
        },
        { actionType: 'SUBJECT_CREATE', status: 'success', payloadDetails: {} },
        {
          actionType: 'SEMESTER_UPDATE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'SECTION_SCHEDULE_CREATE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'CLASS_SESSION_GENERATE',
          status: 'success',
          payloadDetails: {},
        },
        {
          actionType: 'CONFIG_UPDATE',
          status: 'success',
          payloadDetails: { previousValue: '10', newValue: '20' },
        },
        {
          actionType: 'CUSTOM_UNKNOWN_ACTION',
          status: 'failed',
          failureReason: 'ERR',
          payloadDetails: {},
        },
      ];

      mockPrisma.auditLog.findMany.mockResolvedValue(
        actionTypesToTest.map((item, idx) => ({
          logId: idx + 1,
          actorId: ADMIN_ID,
          actionType: item.actionType,
          status: item.status,
          failureReason: item.failureReason ?? null,
          payloadDetails: item.payloadDetails,
          sessionId: 'sess-1',
          createdAt: new Date(baseTime.getTime() - idx * 1000),
          actor: makeActor(ADMIN_ID, 'admin', 'admin'),
          session: {
            sessionId: 'sess-1',
            sessionDate: baseTime,
            schedule: {
              room: { room: 'B3.101' },
              section: {
                subject: { code: 'CS101', name: 'Intro CS' },
              },
            },
          },
        })),
      );

      const res = await service.getAuditLogs({ page: 1, limit: 100 });
      expect(res.data.length).toBe(actionTypesToTest.length);
      expect(res.summary.total).toBe(actionTypesToTest.length);
      // Verify IPv4-mapped IPv6 stripped
      expect(res.data[0].ipAddress).toBe('192.168.1.50');
      expect(res.data[0].deviceInfo).toBe('Safari • iPhone (iOS)');
      expect(res.data[1].deviceInfo).toBe('Mobile / PWA');
      expect(res.data[2].deviceInfo).toBe('Edge • Windows 10/11');
      expect(res.data[3].deviceInfo).toBe('Chrome • macOS');
      expect(res.data[4].deviceInfo).toBe('Firefox • Linux');
    });

    it('should enrich with Attendance records and User profiles (biometric, enrollment, lecturer sections, account init)', async () => {
      mockPrisma.attendance.findMany.mockResolvedValue([
        {
          attendanceId: 'att-new-1',
          sessionId: 'sess-2',
          status: 'late',
          checkInMethod: 'SELF_CHECKIN',
          checkedInAt: new Date('2026-10-20T09:00:00.000Z'),
          note: null,
          enrollment: {
            student: makeActor(STUDENT_ID, 'SV001', 'student'),
            section: {
              subject: { code: 'CS202', name: 'Algorithms' },
              lecturer: makeActor(LECTURER_ID, 'GV001', 'lecturer'),
            },
          },
          session: {
            sessionDate: new Date('2026-10-20T00:00:00.000Z'),
            schedule: { room: { room: 'B1.202' } },
          },
          attendanceDetails: [
            {
              capturedAt: new Date('2026-10-20T09:00:00.000Z'),
              confidence: 0.91,
              deviceInfo: 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0',
              ipAddress: '172.16.5.12',
              recognitionResult: 'matched',
            },
          ],
        },
        {
          attendanceId: 'att-manual-2',
          sessionId: 'sess-2',
          status: 'present',
          checkInMethod: 'MANUAL',
          updatedBy: LECTURER_ID,
          checkedInAt: new Date('2026-10-20T09:05:00.000Z'),
          note: 'Bổ sung điểm danh',
          enrollment: {
            student: makeActor(STUDENT_ID, 'SV001', 'student'),
            section: {
              subject: { code: 'CS202', name: 'Algorithms' },
              lecturer: makeActor(LECTURER_ID, 'GV001', 'lecturer'),
            },
          },
          session: {
            sessionDate: new Date('2026-10-20T00:00:00.000Z'),
            schedule: { room: { room: 'B1.202' } },
          },
          attendanceDetails: [],
        },
      ]);

      mockPrisma.user.findMany.mockResolvedValue([
        {
          userId: STUDENT_ID,
          username: 'SV001',
          fullName: 'SV001 Full',
          email: 'sv001@eiu.edu.vn',
          createdAt: new Date('2026-09-01T00:00:00.000Z'),
          role: { roleName: 'student' },
          studentProfile: {
            registeredAt: new Date('2026-09-02T00:00:00.000Z'),
            encryptedImagePath: '/enc/sv1.bin',
            matrixVersion: 1,
          },
          enrollments: [
            {
              enrollmentId: 'enr-1',
              sectionId: 'sec-1',
              createdAt: new Date('2026-09-03T00:00:00.000Z'),
              section: {
                subject: { code: 'CS202', name: 'Algorithms' },
                semester: { semesterName: 'Fall 2026' },
              },
            },
          ],
          classSections: [],
        },
        {
          userId: LECTURER_ID,
          username: 'GV001',
          fullName: 'GV001 Full',
          email: 'gv001@eiu.edu.vn',
          createdAt: new Date('2026-08-15T00:00:00.000Z'),
          role: { roleName: 'lecturer' },
          studentProfile: null,
          enrollments: [],
          classSections: [
            {
              sectionId: 'sec-1',
              createdAt: new Date('2026-08-20T00:00:00.000Z'),
              subject: { code: 'CS202', name: 'Algorithms' },
              semester: { semesterName: 'Fall 2026' },
            },
          ],
        },
      ]);

      const res = await service.getAuditLogs({ page: 1, limit: 20 });
      expect(res.data.length).toBeGreaterThanOrEqual(6);

      // Test filtering by role, category, method, status, search, and date range
      const filteredRes = await service.getAuditLogs({
        role: 'student',
        category: 'attendance',
        method: 'SELF_CHECKIN',
        status: 'success',
        search: 'CS202',
        from: '2026-10-19',
        to: '2026-10-21',
        page: 1,
        limit: 10,
      });
      expect(filteredRes.data).toHaveLength(1);
      expect(filteredRes.data[0].id).toBe('att-att-new-1');
    });
  });
});
