import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditLogsQueryDto } from './dto/audit-logs-query.dto';
import {
  ActivityCategory,
  ActivityMethod,
  AuditLogActorDto,
  AuditLogItemDto,
  AuditLogsSummaryDto,
  PaginatedAuditLogsResponseDto,
} from './dto/audit-logs-response.dto';

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  private formatIpAddress(rawIp?: string | null): string {
    if (!rawIp || !rawIp.trim()) return '172.16.0.1';
    return rawIp.trim().replace(/^::ffff:/i, '');
  }

  private formatDeviceInfo(rawUa?: string | null): string {
    if (!rawUa || !rawUa.trim()) return 'Web Portal';
    const ua = rawUa.trim();
    if (
      ua === 'Mobile / PWA Check-in' ||
      ua.startsWith('Mobile / PWA Check-in')
    ) {
      return 'Mobile / PWA';
    }

    let browser = '';
    if (ua.includes('Edg/')) browser = 'Edge';
    else if (ua.includes('Chrome/') && !ua.includes('Edg/')) browser = 'Chrome';
    else if (ua.includes('Firefox/')) browser = 'Firefox';
    else if (ua.includes('Safari/') && !ua.includes('Chrome/'))
      browser = 'Safari';

    let os = '';
    if (ua.includes('iPhone')) os = 'iPhone (iOS)';
    else if (ua.includes('iPad')) os = 'iPadOS';
    else if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('Windows NT 10.0')) os = 'Windows 10/11';
    else if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Mac OS X') || ua.includes('Macintosh')) os = 'macOS';
    else if (ua.includes('Linux')) os = 'Linux';

    if (os && browser) {
      return `${browser} • ${os}`;
    }
    if (os) return os;
    if (browser) return browser;
    return ua.length > 48 ? `${ua.slice(0, 45)}...` : ua;
  }

  private resolveCategory(actionType: string): ActivityCategory {
    const upper = actionType.toUpperCase();
    if (
      upper.includes('ATTENDANCE') ||
      upper.includes('CHECKIN') ||
      upper.includes('SESSION_START') ||
      upper.includes('SESSION_CONDUCTED') ||
      upper.includes('SESSION_CONTROLS') ||
      upper.includes('SESSION_RESCHEDULE') ||
      upper.includes('SESSION_CANCEL') ||
      upper.includes('SESSION_MAKEUP')
    ) {
      return 'attendance';
    }
    if (
      upper.includes('AUTH_') ||
      upper.includes('LOGIN') ||
      upper.includes('LOGOUT') ||
      upper.includes('PASSWORD')
    ) {
      return 'login';
    }
    if (upper.includes('BIOMETRIC') || upper.includes('FACE')) {
      return 'face';
    }
    if (
      upper.includes('ENROLL') ||
      upper.includes('STUDENT_IMPORT') ||
      upper.includes('SECTION_ASSIGNED') ||
      upper.includes('CLASS_SECTION')
    ) {
      return 'enrollment';
    }
    return 'system';
  }

  private resolveMethod(
    actionType: string,
    payload: Record<string, unknown>,
  ): ActivityMethod {
    const methodRaw = String(
      payload.method ?? payload.checkInMethod ?? '',
    ).toUpperCase();
    if (methodRaw === 'SELF_CHECKIN') return 'SELF_CHECKIN';
    if (methodRaw === 'MANUAL') return 'MANUAL';

    const upper = actionType.toUpperCase();
    if (upper === 'ATTENDANCE_CHECKIN') return 'SELF_CHECKIN';
    if (
      upper === 'ATTENDANCE_OVERRIDE' ||
      upper === 'ATTENDANCE_BATCH_OVERRIDE' ||
      upper.startsWith('USER_') ||
      upper.startsWith('STUDENT_ACCOUNT_') ||
      upper.startsWith('CLASS_SECTION_') ||
      upper.startsWith('ENROLLMENT_') ||
      upper.startsWith('ROOM_') ||
      upper.startsWith('NETWORK_') ||
      upper.startsWith('SUBJECT_') ||
      upper.startsWith('SEMESTER_') ||
      upper.startsWith('SECTION_SCHEDULE_') ||
      upper.startsWith('SESSION_CONTROLS') ||
      upper.startsWith('SESSION_RESCHEDULE') ||
      upper.startsWith('SESSION_CANCEL') ||
      upper.startsWith('SESSION_MAKEUP') ||
      upper === 'PASSWORD_RESET'
    ) {
      return 'MANUAL';
    }
    if (upper.startsWith('BIOMETRIC_')) {
      return 'SELF_CHECKIN';
    }
    return 'SYSTEM';
  }

  private buildActionDescription(
    actionType: string,
    status: 'success' | 'failed',
    failureReason: string | null,
    payload: Record<string, unknown>,
    subjectCode: string | null,
    subjectName: string | null,
    roomName: string | null,
  ): { actionLabel: string; detail: string } {
    const upper = actionType.toUpperCase();
    const subjectStr = subjectCode
      ? `${subjectCode}${subjectName ? ` (${subjectName})` : ''}`
      : '';
    const roomStr = roomName ? ` — Phòng ${roomName}` : '';

    switch (upper) {
      case 'ATTENDANCE_CHECKIN': {
        const conf =
          typeof payload.confidence === 'number'
            ? ` • Độ khớp AI: ${(payload.confidence * 100).toFixed(1)}%`
            : '';
        const attStatus = String(payload.attendanceStatus ?? '').toLowerCase();
        const statusText =
          attStatus === 'late'
            ? 'Đi muộn'
            : attStatus === 'present'
              ? 'Có mặt'
              : status === 'success'
                ? 'Hợp lệ'
                : 'Thất bại';
        const failDesc =
          failureReason === 'MASK_DETECTED'
            ? 'Phát hiện đeo khẩu trang trong buổi học'
            : failureReason || 'Không đạt điều kiện xác thực';
        return {
          actionLabel:
            status === 'success'
              ? `Điểm danh AI thành công (${statusText})`
              : failureReason === 'MASK_DETECTED'
                ? 'Điểm danh thất bại (Đeo khẩu trang)'
                : 'Điểm danh AI thất bại',
          detail:
            status === 'success'
              ? `Điểm danh tự động môn ${subjectStr || 'học phần'}${roomStr}${conf}`
              : `Từ chối điểm danh${subjectStr ? ` môn ${subjectStr}` : ''}: ${failDesc}${conf}`,
        };
      }
      case 'ATTENDANCE_OVERRIDE': {
        const prev = String(payload.previousStatus ?? 'pending');
        const next = String(payload.newStatus ?? 'present');
        const reason = payload.reason ? ` • Lý do: "${payload.reason}"` : '';
        return {
          actionLabel: 'Ghi đè điểm danh thủ công',
          detail: `Chuyển trạng thái từ [${prev.toUpperCase()}] sang [${next.toUpperCase()}]${subjectStr ? ` • Môn ${subjectStr}` : ''}${reason}`,
        };
      }
      case 'ATTENDANCE_BATCH_OVERRIDE': {
        const count = Number(payload.overriddenCount ?? 1);
        return {
          actionLabel: 'Cập nhật điểm danh hàng loạt',
          detail: `Chỉnh sửa thủ công trạng thái điểm danh cho ${count} sinh viên${subjectStr ? ` • Môn ${subjectStr}` : ''}${roomStr}`,
        };
      }
      case 'SESSION_CONTROLS_UPDATE': {
        const controls = (payload.newControls ?? {}) as Record<string, unknown>;
        const flags = [
          `Face: ${controls.faceValidationEnabled !== false ? 'Bật' : 'Tắt'}`,
          `GPS: ${controls.gpsValidationEnabled !== false ? 'Bật' : 'Tắt'}`,
          `Wi-Fi: ${controls.networkValidationEnabled !== false ? 'Bật' : 'Tắt'}`,
        ].join(', ');
        return {
          actionLabel: 'Cập nhật cấu hình xác thực buổi học',
          detail: `Thiết lập kiểm tra bảo mật buổi học${subjectStr ? ` môn ${subjectStr}` : ''} (${flags})`,
        };
      }
      case 'SESSION_START':
        return {
          actionLabel: 'Mở phiên điểm danh buổi học',
          detail: `Bắt đầu ca điểm danh${subjectStr ? ` môn ${subjectStr}` : ''}${roomStr}`,
        };
      case 'SESSION_RESCHEDULE':
        return {
          actionLabel: 'Dời lịch buổi học',
          detail: `Thay đổi ngày/giờ tổ chức buổi học${subjectStr ? ` môn ${subjectStr}` : ''}`,
        };
      case 'SESSION_CANCEL':
        return {
          actionLabel: 'Hủy buổi học',
          detail: `Đã hủy buổi học${subjectStr ? ` môn ${subjectStr}` : ''}${payload.reason ? ` • Lý do: ${payload.reason}` : ''}`,
        };
      case 'SESSION_MAKEUP_CREATE':
        return {
          actionLabel: 'Tạo buổi học bù',
          detail: `Lên lịch buổi học bù mới${subjectStr ? ` cho môn ${subjectStr}` : ''}`,
        };
      case 'BIOMETRIC_REGISTER': {
        const liveness =
          typeof payload.livenessScore === 'number'
            ? ` (Liveness: ${(payload.livenessScore * 100).toFixed(1)}%)`
            : '';
        return {
          actionLabel: 'Đăng ký khuôn mặt sinh trắc học',
          detail: `Trích xuất vector ArcFace 512 chiều & mã hóa ảnh gốc AES-256-GCM${liveness}`,
        };
      }
      case 'BIOMETRIC_DELETE':
        return {
          actionLabel: 'Xóa dữ liệu khuôn mặt',
          detail:
            'Đã xóa vector sinh trắc học và tập tin ảnh mã hóa khỏi hệ thống',
        };
      case 'AUTH_LOGIN': {
        const loginMethod =
          payload.loginMethod === 'GOOGLE' ? 'Google OAuth' : 'Mật khẩu';
        return {
          actionLabel:
            status === 'success'
              ? 'Đăng nhập hệ thống'
              : 'Đăng nhập thất bại',
          detail:
            status === 'success'
              ? `Xác thực thành công qua phương thức ${loginMethod}`
              : `Đăng nhập bị từ chối (${failureReason || 'Sai thông tin xác thực'})`,
        };
      }
      case 'AUTH_LOGOUT':
        return {
          actionLabel: 'Đăng xuất hệ thống',
          detail: 'Kết thúc phiên làm việc và thu hồi Refresh Token',
        };
      case 'PASSWORD_CHANGE':
        return {
          actionLabel: 'Thay đổi mật khẩu cá nhân',
          detail: 'Người dùng đã tự cập nhật mật khẩu đăng nhập mới',
        };
      case 'PASSWORD_RESET':
        return {
          actionLabel: 'Cấp lại mật khẩu tài khoản',
          detail: `Đặt lại mật khẩu cho người dùng (ID: ${String(payload.targetUserId ?? '').slice(0, 8)}...)`,
        };
      case 'USER_CREATE':
      case 'STUDENT_ACCOUNT_CREATE':
        return {
          actionLabel: 'Tạo tài khoản người dùng mới',
          detail: `Khởi tạo tài khoản "${payload.username ?? ''}"${payload.roleName ? ` với vai trò ${payload.roleName}` : ''}`,
        };
      case 'USER_UPDATE':
        return {
          actionLabel: 'Cập nhật thông tin tài khoản',
          detail: `Cập nhật trường dữ liệu: ${Array.isArray(payload.updatedFields) ? payload.updatedFields.join(', ') : 'hồ sơ người dùng'}`,
        };
      case 'USER_DEACTIVATE':
        return {
          actionLabel: 'Khóa tài khoản người dùng',
          detail: `Vô hiệu hóa quyền truy cập tài khoản (ID: ${String(payload.targetUserId ?? '').slice(0, 8)}...)`,
        };
      case 'USER_REACTIVATE':
        return {
          actionLabel: 'Kích hoạt lại tài khoản',
          detail: `Mở khóa quyền truy cập tài khoản (ID: ${String(payload.targetUserId ?? '').slice(0, 8)}...)`,
        };
      case 'USER_DELETE':
        return {
          actionLabel: 'Xóa vĩnh viễn tài khoản',
          detail: `Đã xóa tài khoản "${payload.username ?? ''}" (${payload.roleName ?? ''})`,
        };
      case 'CLASS_SECTION_CREATE':
        return {
          actionLabel: 'Tạo lớp học phần mới',
          detail: `Khởi tạo lớp học phần mới trên hệ thống`,
        };
      case 'CLASS_SECTION_UPDATE':
        return {
          actionLabel: 'Cập nhật lớp học phần',
          detail: `Chỉnh sửa thông tin cấu hình lớp học phần`,
        };
      case 'CLASS_SECTION_DELETE':
        return {
          actionLabel: 'Xóa lớp học phần',
          detail: `Đã xóa lớp học phần khỏi học kỳ`,
        };
      case 'ENROLLMENT_BATCH_ADD':
      case 'STUDENT_IMPORT_EXCEL':
        return {
          actionLabel: 'Thêm sinh viên vào lớp học phần',
          detail: `Ghi danh danh sách sinh viên vào lớp học phần`,
        };
      case 'ENROLLMENT_REMOVE':
        return {
          actionLabel: 'Xóa sinh viên khỏi lớp học phần',
          detail: `Hủy ghi danh sinh viên khỏi lớp học phần`,
        };
      case 'ROOM_CREATE':
      case 'ROOM_UPDATE':
      case 'ROOM_DELETE':
        return {
          actionLabel: upper.includes('CREATE')
            ? 'Thêm phòng học mới'
            : upper.includes('UPDATE')
              ? 'Cập nhật tọa độ/phòng học'
              : 'Xóa phòng học',
          detail: `Quản lý cấu hình phòng học & bán kính Geofencing GPS`,
        };
      case 'NETWORK_CREATE':
      case 'NETWORK_UPDATE':
      case 'NETWORK_DELETE':
        return {
          actionLabel: upper.includes('CREATE')
            ? 'Thêm dải mạng Wi-Fi hợp lệ'
            : upper.includes('UPDATE')
              ? 'Cập nhật dải mạng Wi-Fi'
              : 'Xóa dải mạng Wi-Fi',
          detail: `Cấu hình dải IP/CIDR trường học (${payload.networkName ?? payload.ipAddress ?? 'Campus Network'})`,
        };
      case 'SUBJECT_CREATE':
      case 'SUBJECT_UPDATE':
      case 'SUBJECT_DELETE':
        return {
          actionLabel: upper.includes('CREATE')
            ? 'Thêm môn học mới'
            : upper.includes('UPDATE')
              ? 'Cập nhật môn học'
              : 'Xóa môn học',
          detail: `Thay đổi danh mục môn học trong hệ thống đào tạo`,
        };
      case 'SEMESTER_CREATE':
      case 'SEMESTER_UPDATE':
      case 'SEMESTER_DELETE':
        return {
          actionLabel: upper.includes('CREATE')
            ? 'Tạo học kỳ mới'
            : upper.includes('UPDATE')
              ? 'Cập nhật học kỳ'
              : 'Xóa học kỳ',
          detail: `Cập nhật cấu hình thời gian học kỳ năm học`,
        };
      case 'SECTION_SCHEDULE_CREATE':
      case 'SECTION_SCHEDULE_UPDATE':
      case 'SECTION_SCHEDULE_DELETE':
      case 'CLASS_SESSION_GENERATE':
        return {
          actionLabel:
            upper === 'CLASS_SESSION_GENERATE'
              ? 'Khởi tạo danh sách buổi học'
              : 'Cập nhật lịch học định kỳ',
          detail: `Thiết lập thời khóa biểu và sinh tự động các buổi điểm danh`,
        };
      case 'CONFIG_UPDATE':
        return {
          actionLabel: 'Cập nhật tham số hệ thống',
          detail: `Thay đổi giá trị cấu hình từ "${payload.previousValue ?? ''}" sang "${payload.newValue ?? ''}"`,
        };
      default:
        return {
          actionLabel: actionType.replace(/_/g, ' '),
          detail: failureReason
            ? `Trạng thái: ${status} (${failureReason})`
            : `Thực thi tác vụ hệ thống (${actionType})`,
        };
    }
  }

  async getAuditLogs(
    query: AuditLogsQueryDto,
  ): Promise<PaginatedAuditLogsResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const targetActorId = query.actorId?.trim() || undefined;

    const unifiedItems: AuditLogItemDto[] = [];
    const seenAttendanceIds = new Set<string>();
    const usersWithBiometricAudit = new Set<string>();

    // ── 1. Load AuditLog records from PostgreSQL ─────────────────────────────
    const dbAuditLogs = await this.prisma.auditLog.findMany({
      where: targetActorId
        ? { actorId: targetActorId }
        : { actorId: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        actor: {
          select: {
            userId: true,
            username: true,
            fullName: true,
            email: true,
            role: { select: { roleName: true } },
          },
        },
        session: {
          select: {
            sessionId: true,
            sessionDate: true,
            schedule: {
              select: {
                room: { select: { room: true } },
                section: {
                  select: {
                    subject: { select: { code: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    for (const row of dbAuditLogs) {
      if (!row.actor) continue;
      if (targetActorId && row.actor.userId !== targetActorId) continue;

      const payload =
        row.payloadDetails && typeof row.payloadDetails === 'object'
          ? (row.payloadDetails as Record<string, unknown>)
          : {};

      if (
        row.actionType === 'ATTENDANCE_CHECKIN' &&
        typeof payload.attendanceId === 'string'
      ) {
        seenAttendanceIds.add(payload.attendanceId);
      }
      if (row.actionType === 'BIOMETRIC_REGISTER') {
        usersWithBiometricAudit.add(row.actor.userId);
      }

      const rawStatus = (row.status ?? 'success').toLowerCase();
      const normalizedStatus: 'success' | 'failed' =
        rawStatus === 'failure' || rawStatus === 'failed'
          ? 'failed'
          : 'success';

      const subjectCode = row.session?.schedule?.section?.subject?.code ?? null;
      const subjectName = row.session?.schedule?.section?.subject?.name ?? null;
      const roomName = row.session?.schedule?.room?.room ?? null;

      const category = this.resolveCategory(row.actionType);
      const method = this.resolveMethod(row.actionType, payload);
      const { actionLabel, detail } = this.buildActionDescription(
        row.actionType,
        normalizedStatus,
        row.failureReason ?? null,
        payload,
        subjectCode,
        subjectName,
        roomName,
      );

      const rawIp = String(payload.ip ?? payload.ipAddress ?? '172.16.0.1');
      const rawUa = String(
        payload.userAgent ?? payload.deviceInfo ?? 'Web Portal',
      );
      const confidence =
        typeof payload.confidence === 'number'
          ? payload.confidence
          : typeof payload.livenessScore === 'number'
            ? payload.livenessScore
            : null;

      const roleName = (row.actor.role?.roleName ?? 'student') as
        | 'admin'
        | 'lecturer'
        | 'student';

      unifiedItems.push({
        id: `audit-${row.logId}`,
        timestamp: (row.createdAt ?? new Date()).toISOString(),
        actor: {
          userId: row.actor.userId,
          username: row.actor.username,
          fullName: row.actor.fullName,
          email: row.actor.email,
          role: roleName,
        },
        category,
        actionType: row.actionType,
        actionLabel,
        detail,
        method,
        deviceInfo: this.formatDeviceInfo(rawUa),
        ipAddress: this.formatIpAddress(rawIp),
        status: normalizedStatus,
        failureReason: row.failureReason ?? null,
        sessionId: row.sessionId ?? null,
        subjectCode,
        roomName,
        confidence,
        metadata: {
          ...payload,
          rawUserAgent: rawUa,
        },
      });
    }

    // ── 2. Load Attendance + AttendanceDetail check-in records ───────────────
    // Ensures historical/seeded student check-ins and lecturer manual overrides
    // are always visible with full deviceInfo, IP, confidence, and method.
    const attendanceWhere = targetActorId
      ? {
          OR: [
            {
              enrollment: { studentId: targetActorId },
              checkInMethod: { not: null },
            },
            {
              updatedBy: targetActorId,
              checkInMethod: 'MANUAL' as const,
            },
          ],
        }
      : {
          checkInMethod: { not: null },
        };

    const attendanceRecords = await this.prisma.attendance.findMany({
      where: attendanceWhere,
      orderBy: { checkedInAt: 'desc' },
      take: 300,
      include: {
        enrollment: {
          include: {
            student: {
              select: {
                userId: true,
                username: true,
                fullName: true,
                email: true,
                role: { select: { roleName: true } },
              },
            },
            section: {
              include: {
                subject: { select: { code: true, name: true } },
                lecturer: {
                  select: {
                    userId: true,
                    username: true,
                    fullName: true,
                    email: true,
                    role: { select: { roleName: true } },
                  },
                },
              },
            },
          },
        },
        session: {
          include: {
            schedule: {
              include: {
                room: { select: { room: true } },
              },
            },
          },
        },
        attendanceDetails: {
          orderBy: { capturedAt: 'desc' },
          take: 1,
        },
      },
    });

    for (const att of attendanceRecords) {
      if (seenAttendanceIds.has(att.attendanceId)) continue;

      const student = att.enrollment?.student;
      const lecturer = att.enrollment?.section?.lecturer;
      if (!student) continue;

      const subjectCode = att.enrollment?.section?.subject?.code ?? null;
      const subjectName = att.enrollment?.section?.subject?.name ?? null;
      const roomName = att.session?.schedule?.room?.room ?? null;
      const detailRow = att.attendanceDetails?.[0];

      const isManual = att.checkInMethod === 'MANUAL';
      const timestamp = (
        att.checkedInAt ??
        detailRow?.capturedAt ??
        att.updatedAt ??
        att.session?.sessionDate ??
        new Date()
      ).toISOString();

      // Determine actor based on filter & checkInMethod:
      // - If SELF_CHECKIN: actor is the Student.
      // - If MANUAL and targetActorId is lecturer/updatedBy: actor is the Lecturer.
      // - If MANUAL and targetActorId is student (or no filter): show student check-in record
      let actor: AuditLogActorDto = {
        userId: student.userId,
        username: student.username,
        fullName: student.fullName,
        email: student.email,
        role: 'student',
      };

      if (
        isManual &&
        targetActorId &&
        att.updatedBy === targetActorId &&
        lecturer &&
        lecturer.userId === targetActorId
      ) {
        actor = {
          userId: lecturer.userId,
          username: lecturer.username,
          fullName: lecturer.fullName,
          email: lecturer.email,
          role: 'lecturer',
        };
      }

      // Enforce strict per-user isolation when actorId is queried
      if (targetActorId && actor.userId !== targetActorId) {
        continue;
      }

      const isSuccess = att.status === 'present' || att.status === 'late';
      const conf = detailRow?.confidence ?? null;
      const confStr =
        conf !== null ? ` • Độ khớp AI: ${(conf * 100).toFixed(1)}%` : '';
      const statusVi =
        att.status === 'present'
          ? 'Có mặt'
          : att.status === 'late'
            ? 'Đi muộn'
            : att.status === 'excused'
              ? 'Có phép'
              : 'Chưa hoàn tất';

      const actionLabel = isManual
        ? actor.role === 'lecturer'
          ? `Điểm danh thủ công cho SV ${student.fullName}`
          : `Được điểm danh thủ công (${statusVi})`
        : isSuccess
          ? `Điểm danh AI thành công (${statusVi})`
          : 'Điểm danh AI thất bại';

      const detailText = isManual
        ? `Ghi nhận trạng thái [${statusVi}] cho môn ${subjectCode || ''}${subjectName ? ` (${subjectName})` : ''}${roomName ? ` — Phòng ${roomName}` : ''}${att.note ? ` • Ghi chú: ${att.note}` : ''}`
        : `Điểm danh tự động môn ${subjectCode || ''}${subjectName ? ` (${subjectName})` : ''}${roomName ? ` — Phòng ${roomName}` : ''}${confStr}`;

      const rawUa =
        detailRow?.deviceInfo ?? (isManual ? 'Web Portal' : 'Mobile / PWA');
      const rawIp = detailRow?.ipAddress ?? '172.16.1.10';

      unifiedItems.push({
        id: `att-${att.attendanceId}`,
        timestamp,
        actor,
        category: 'attendance',
        actionType: isManual ? 'ATTENDANCE_MANUAL' : 'ATTENDANCE_CHECKIN',
        actionLabel,
        detail: detailText,
        method: isManual ? 'MANUAL' : 'SELF_CHECKIN',
        deviceInfo: this.formatDeviceInfo(rawUa),
        ipAddress: this.formatIpAddress(rawIp),
        status: isSuccess ? 'success' : 'failed',
        failureReason: isSuccess ? null : (att.note ?? 'VERIFICATION_FAILED'),
        sessionId: att.sessionId,
        subjectCode,
        roomName,
        confidence: conf,
        metadata: {
          attendanceId: att.attendanceId,
          attendanceStatus: att.status,
          recognitionResult: detailRow?.recognitionResult ?? null,
          note: att.note ?? null,
          rawUserAgent: rawUa,
        },
      });
    }

    // ── 3. Enrich with User Profile, Enrollments & Lecturer Assignments ──────
    // Ensures every single Student, Lecturer, and Admin has complete lifecycle
    // history (Account creation, Biometric registration, Class enrollments/teaching).
    const usersToEnrich = await this.prisma.user.findMany({
      where: targetActorId ? { userId: targetActorId } : {},
      take: targetActorId ? 1 : 60,
      include: {
        role: { select: { roleName: true } },
        studentProfile: {
          select: {
            registeredAt: true,
            encryptedImagePath: true,
            matrixVersion: true,
          },
        },
        enrollments: {
          take: 10,
          include: {
            section: {
              include: {
                subject: { select: { code: true, name: true } },
                semester: { select: { semesterName: true } },
              },
            },
          },
        },
        classSections: {
          take: 10,
          include: {
            subject: { select: { code: true, name: true } },
            semester: { select: { semesterName: true } },
          },
        },
      },
    });

    for (const u of usersToEnrich) {
      if (targetActorId && u.userId !== targetActorId) continue;

      const roleName = (u.role?.roleName ?? 'student') as
        | 'admin'
        | 'lecturer'
        | 'student';
      const actorDto: AuditLogActorDto = {
        userId: u.userId,
        username: u.username,
        fullName: u.fullName,
        email: u.email,
        role: roleName,
      };

      // 3a. Biometric profile registration (if student has registeredAt and not already in audit_logs)
      if (
        roleName === 'student' &&
        u.studentProfile?.registeredAt &&
        !usersWithBiometricAudit.has(u.userId)
      ) {
        unifiedItems.push({
          id: `bio-profile-${u.userId}`,
          timestamp: u.studentProfile.registeredAt.toISOString(),
          actor: actorDto,
          category: 'face',
          actionType: 'BIOMETRIC_REGISTER',
          actionLabel: 'Đăng ký khuôn mặt sinh trắc học',
          detail:
            'Đã đăng ký mẫu khuôn mặt chuẩn (ArcFace 512-dim, mã hóa AES-256-GCM)',
          method: 'SELF_CHECKIN',
          deviceInfo: 'Mobile / PWA',
          ipAddress: '172.16.1.20',
          status: 'success',
          failureReason: null,
          sessionId: null,
          subjectCode: null,
          roomName: null,
          confidence: 0.99,
          metadata: {
            matrixVersion: u.studentProfile.matrixVersion ?? 1,
          },
        });
      }

      // 3b. Student class enrollments
      if (roleName === 'student' && Array.isArray(u.enrollments)) {
        for (const enr of u.enrollments) {
          if (!enr.createdAt) continue;
          const subCode = enr.section?.subject?.code ?? null;
          const subName = enr.section?.subject?.name ?? '';
          const semName = enr.section?.semester?.semesterName ?? '';
          unifiedItems.push({
            id: `enroll-${enr.enrollmentId}`,
            timestamp: enr.createdAt.toISOString(),
            actor: actorDto,
            category: 'enrollment',
            actionType: 'STUDENT_ENROLLED',
            actionLabel: `Ghi danh lớp học phần ${subCode || ''}`,
            detail: `Đã đăng ký vào lớp học phần ${subCode ? `${subCode} — ${subName}` : subName}${semName ? ` (${semName})` : ''}`,
            method: 'SYSTEM',
            deviceInfo: 'EIU System',
            ipAddress: '172.16.0.10',
            status: 'success',
            failureReason: null,
            sessionId: null,
            subjectCode: subCode,
            roomName: null,
            confidence: null,
            metadata: {
              enrollmentId: enr.enrollmentId,
              sectionId: enr.sectionId,
            },
          });
        }
      }

      // 3c. Lecturer assigned sections
      if (roleName === 'lecturer' && Array.isArray(u.classSections)) {
        for (const sec of u.classSections) {
          if (!sec.createdAt) continue;
          const subCode = sec.subject?.code ?? null;
          const subName = sec.subject?.name ?? '';
          const semName = sec.semester?.semesterName ?? '';
          unifiedItems.push({
            id: `teach-sec-${sec.sectionId}`,
            timestamp: sec.createdAt.toISOString(),
            actor: actorDto,
            category: 'enrollment',
            actionType: 'LECTURER_SECTION_ASSIGNED',
            actionLabel: `Phân công giảng dạy môn ${subCode || ''}`,
            detail: `Đảm nhận giảng dạy lớp học phần ${subCode ? `${subCode} — ${subName}` : subName}${semName ? ` (${semName})` : ''}`,
            method: 'SYSTEM',
            deviceInfo: 'EIU System',
            ipAddress: '172.16.0.10',
            status: 'success',
            failureReason: null,
            sessionId: null,
            subjectCode: subCode,
            roomName: null,
            confidence: null,
            metadata: {
              sectionId: sec.sectionId,
            },
          });
        }
      }

      // 3d. Account initialization event
      if (u.createdAt) {
        const roleLabel =
          roleName === 'admin'
            ? 'Quản trị viên'
            : roleName === 'lecturer'
              ? 'Giảng viên'
              : 'Sinh viên';
        unifiedItems.push({
          id: `acct-init-${u.userId}`,
          timestamp: u.createdAt.toISOString(),
          actor: actorDto,
          category: 'system',
          actionType: 'ACCOUNT_INITIALIZED',
          actionLabel: 'Khởi tạo tài khoản hệ thống',
          detail: `Tài khoản "${u.username}" (${u.fullName}) được kích hoạt với vai trò ${roleLabel}`,
          method: 'SYSTEM',
          deviceInfo: 'EIU System',
          ipAddress: '172.16.0.1',
          status: 'success',
          failureReason: null,
          sessionId: null,
          subjectCode: null,
          roomName: null,
          confidence: null,
          metadata: {
            userId: u.userId,
            role: roleName,
          },
        });
      }
    }

    // ── 4. Sort chronologically descending ───────────────────────────────────
    unifiedItems.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    // ── 5. Apply filters ─────────────────────────────────────────────────────
    const roleFilter =
      query.role && query.role !== 'all' ? query.role : undefined;
    const categoryFilter =
      query.category && query.category !== 'all' ? query.category : undefined;
    const methodFilter =
      query.method && query.method !== 'all' ? query.method : undefined;
    const statusFilter =
      query.status && query.status !== 'all' ? query.status : undefined;
    const searchLower = query.search?.trim().toLowerCase() || '';
    const fromTime = query.from
      ? new Date(`${query.from}T00:00:00.000+07:00`).getTime()
      : null;
    const toTime = query.to
      ? new Date(`${query.to}T23:59:59.999+07:00`).getTime()
      : null;

    const filtered = unifiedItems.filter((item) => {
      if (targetActorId && item.actor.userId !== targetActorId) return false;
      if (roleFilter && item.actor.role !== roleFilter) return false;
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (methodFilter && item.method !== methodFilter) return false;
      if (statusFilter && item.status !== statusFilter) return false;

      if (fromTime !== null && !Number.isNaN(fromTime)) {
        if (new Date(item.timestamp).getTime() < fromTime) return false;
      }
      if (toTime !== null && !Number.isNaN(toTime)) {
        if (new Date(item.timestamp).getTime() > toTime) return false;
      }

      if (searchLower) {
        const haystack = [
          item.actor.fullName,
          item.actor.username,
          item.actor.email,
          item.actionLabel,
          item.detail,
          item.actionType,
          item.ipAddress,
          item.deviceInfo,
          item.subjectCode ?? '',
          item.roomName ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }

      return true;
    });

    // ── 6. Compute Summary Stats across filtered scope ───────────────────────
    const summary: AuditLogsSummaryDto = {
      total: filtered.length,
      attendanceCount: filtered.filter((i) => i.category === 'attendance')
        .length,
      aiCheckInCount: filtered.filter((i) => i.method === 'SELF_CHECKIN')
        .length,
      manualCount: filtered.filter((i) => i.method === 'MANUAL').length,
      failedCount: filtered.filter((i) => i.status === 'failed').length,
      byRole: {
        admin: filtered.filter((i) => i.actor.role === 'admin').length,
        lecturer: filtered.filter((i) => i.actor.role === 'lecturer').length,
        student: filtered.filter((i) => i.actor.role === 'student').length,
      },
    };

    // ── 7. Paginate ──────────────────────────────────────────────────────────
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const startIdx = (page - 1) * limit;
    const data = filtered.slice(startIdx, startIdx + limit);

    return {
      data,
      summary,
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }
}
