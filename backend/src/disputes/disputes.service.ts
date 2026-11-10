import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { DisputeStatus } from '../generated/prisma/client';

@Injectable()
export class DisputesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    query: { page?: number; limit?: number; status?: string },
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const skip = (page - 1) * limit;

    const where: any = {};

    if (query.status && query.status.toLowerCase() !== 'all') {
      const normalized = query.status.toLowerCase();
      if (['pending', 'approved', 'rejected'].includes(normalized)) {
        where.status = normalized as DisputeStatus;
      }
    }

    if (actorRole === 'lecturer') {
      where.attendance = {
        enrollment: {
          section: { lecturerId: actorId },
        },
      };
    } else if (actorRole === 'student') {
      where.attendance = {
        enrollment: {
          studentId: actorId,
        },
      };
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.attendanceDispute.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          attendance: {
            include: {
              session: { select: { sessionDate: true } },
              enrollment: {
                include: {
                  student: {
                    select: { userId: true, username: true, fullName: true },
                  },
                  section: {
                    include: {
                      subject: { select: { code: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.attendanceDispute.count({ where }),
    ]);

    const data = items.map((d) => this.mapDispute(d));

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async createDispute(
    dto: { attendanceId: string; reason: string; evidenceImagePath?: string },
    studentId: string,
  ) {
    if (!dto.attendanceId || !dto.reason?.trim()) {
      throw new BadRequestException('attendanceId and reason are required.');
    }

    const attendance = await this.prisma.attendance.findUnique({
      where: { attendanceId: dto.attendanceId },
      include: {
        session: { select: { sessionId: true, sessionDate: true } },
        enrollment: {
          include: {
            student: {
              select: { userId: true, username: true, fullName: true },
            },
            section: {
              include: {
                subject: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
    });

    if (!attendance) {
      throw new NotFoundException('Attendance record not found.');
    }

    if (attendance.enrollment.studentId !== studentId) {
      throw new ForbiddenException(
        'You can only submit a dispute for your own attendance record.',
      );
    }

    const existing = await this.prisma.attendanceDispute.findFirst({
      where: { attendanceId: dto.attendanceId, status: 'pending' },
    });
    if (existing) {
      throw new ConflictException(
        'A pending dispute already exists for this attendance record.',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const dispute = await tx.attendanceDispute.create({
        data: {
          attendanceId: dto.attendanceId,
          reason: dto.reason.trim(),
          evidenceImagePath: dto.evidenceImagePath ?? null,
          status: 'pending',
        },
        include: {
          attendance: {
            include: {
              session: { select: { sessionDate: true } },
              enrollment: {
                include: {
                  student: {
                    select: { userId: true, username: true, fullName: true },
                  },
                  section: {
                    include: {
                      subject: { select: { code: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: studentId,
          sessionId: attendance.session.sessionId,
          actionType: 'DISPUTE_SUBMIT',
          status: 'success',
          payloadDetails: {
            disputeId: dispute.disputeId,
            attendanceId: dto.attendanceId,
            subjectCode: attendance.enrollment.section.subject.code,
          },
        },
      });

      return dispute;
    });

    return this.mapDispute(created);
  }

  async resolveDispute(
    disputeId: string,
    dto: { status: string; lecturerNote?: string },
    actorId: string,
    actorRole: 'admin' | 'lecturer',
  ) {
    const normalizedStatus = dto.status?.toLowerCase();
    if (normalizedStatus !== 'approved' && normalizedStatus !== 'rejected') {
      throw new BadRequestException(
        'Status must be either APPROVED or REJECTED.',
      );
    }

    const dispute = await this.prisma.attendanceDispute.findUnique({
      where: { disputeId },
      include: {
        attendance: {
          include: {
            session: { select: { sessionId: true, sessionDate: true } },
            enrollment: {
              include: {
                student: {
                  select: { userId: true, username: true, fullName: true },
                },
                section: {
                  include: {
                    subject: { select: { code: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!dispute) {
      throw new NotFoundException(`Dispute ${disputeId} not found.`);
    }

    if (
      actorRole === 'lecturer' &&
      dispute.attendance.enrollment.section.lecturerId !== actorId
    ) {
      throw new ForbiddenException(
        'You do not have permission to resolve this dispute.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.attendanceDispute.update({
        where: { disputeId },
        data: {
          status: normalizedStatus,
          lecturerNote:
            dto.lecturerNote?.trim() ||
            (normalizedStatus === 'approved'
              ? 'Đã chấp thuận khiếu nại chuyên cần.'
              : 'Từ chối khiếu nại chuyên cần.'),
          resolvedAt: new Date(),
          resolvedBy: actorId,
        },
        include: {
          attendance: {
            include: {
              session: { select: { sessionDate: true } },
              enrollment: {
                include: {
                  student: {
                    select: { userId: true, username: true, fullName: true },
                  },
                  section: {
                    include: {
                      subject: { select: { code: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (normalizedStatus === 'approved') {
        await tx.attendance.update({
          where: { attendanceId: dispute.attendanceId },
          data: {
            status: 'excused',
            updatedBy: actorId,
            updatedAt: new Date(),
            note: 'Cập nhật từ khiếu nại đã duyệt',
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId,
          sessionId: dispute.attendance.session.sessionId,
          actionType: 'DISPUTE_RESOLVE',
          status: 'success',
          payloadDetails: {
            disputeId,
            attendanceId: dispute.attendanceId,
            resolution: normalizedStatus,
            studentUsername: dispute.attendance.enrollment.student.username,
          },
        },
      });

      return res;
    });

    return this.mapDispute(updated);
  }

  private mapDispute(d: any) {
    const sessionDateStr = d.attendance?.session?.sessionDate
      ? new Date(d.attendance.session.sessionDate).toISOString().slice(0, 10)
      : '';
    const createdAtDate = d.createdAt ? new Date(d.createdAt) : new Date();
    const vnCreated = new Date(createdAtDate.getTime() + 7 * 60 * 60 * 1000);
    const submittedAtStr = vnCreated
      .toISOString()
      .slice(0, 16)
      .replace('T', ' ');

    return {
      id: d.disputeId,
      disputeId: d.disputeId,
      attendanceId: d.attendanceId,
      studentName: d.attendance?.enrollment?.student?.fullName ?? '',
      mssv: d.attendance?.enrollment?.student?.username ?? '',
      classId: d.attendance?.enrollment?.section?.subject?.code ?? '',
      className: d.attendance?.enrollment?.section?.subject?.name ?? '',
      sessionDate: sessionDateStr,
      reason: d.reason,
      evidenceUrl: d.evidenceImagePath ?? null,
      status: (d.status?.toLowerCase() ?? 'pending') as
        | 'pending'
        | 'approved'
        | 'rejected',
      submittedAt: submittedAtStr,
      createdAt: createdAtDate.toISOString(),
      originalStatus:
        d.attendance?.status === 'late'
          ? ('late' as const)
          : ('absent' as const),
      lecturerNote: d.lecturerNote ?? null,
    };
  }
}
