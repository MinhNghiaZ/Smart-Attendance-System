import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateClassSectionDto } from './dto/create-class-section.dto';
import { UpdateClassSectionDto } from './dto/update-class-section.dto';
import { ClassSectionQueryDto } from './dto/class-section-query.dto';
import {
  ClassSectionDetailResponseDto,
  ClassSectionResponseDto,
  DeleteClassSectionResponseDto,
  PaginatedClassSectionResponseDto,
  PaginationMetaDto,
} from './dto/class-section-response.dto';

/**
 * ClassSectionsService — CRUD for class_section.
 *
 * Key invariants:
 *  - Lecturer role: GET list is auto-scoped to lecturerId = req.user.sub.
 *    Client-supplied lecturerId query param is ignored for lecturer role.
 *  - Student role: GET list is auto-scoped to sections with enrollment.studentId = req.user.sub.
 *  - No OwnershipGuard — all ownership checks live here in the service layer.
 *  - DELETE is blocked if enrollments or class_sessions exist (pre-check before FK cascade).
 *  - Updating lecturerId triggers overlap re-validation of all existing schedules for this section.
 */
@Injectable()
export class ClassSectionsService {
  private readonly logger = new Logger(ClassSectionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Create Section ─────────────────────────────────────────────────────────

  async createSection(
    dto: CreateClassSectionDto,
    adminId: string,
  ): Promise<ClassSectionResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Validate subject (must exist and be active)
      const subject = await tx.subject.findUnique({ where: { subjectId: dto.subjectId } });
      if (!subject) throw new NotFoundException(`Subject ${dto.subjectId} not found.`);
      if (!subject.isActive) {
        throw new BadRequestException(`Subject "${subject.code}" is not active.`);
      }

      // 2. Validate semester
      const semester = await tx.semester.findUnique({ where: { semesterId: dto.semesterId } });
      if (!semester) throw new NotFoundException(`Semester ${dto.semesterId} not found.`);

      // 3. Validate lecturer (must exist, be active, and have role 'lecturer')
      const lecturer = await tx.user.findUnique({
        where: { userId: dto.lecturerId },
        include: { role: { select: { roleName: true } } },
      });
      if (!lecturer) throw new NotFoundException(`User ${dto.lecturerId} not found.`);
      if (!lecturer.isActive) {
        throw new BadRequestException(`User "${lecturer.username}" is not active.`);
      }
      if (lecturer.role.roleName !== 'lecturer') {
        throw new BadRequestException(
          `User "${lecturer.username}" does not have the "lecturer" role.`,
        );
      }

      // 4. Create section
      const section = await tx.classSection.create({
        data: {
          subjectId: dto.subjectId,
          semesterId: dto.semesterId,
          lecturerId: dto.lecturerId,
        },
        include: {
          subject: { select: { subjectId: true, code: true, name: true, credit: true } },
          semester: {
            select: {
              semesterId: true,
              semesterName: true,
              code: true,
              isActive: true,
            },
          },
          lecturer: { select: { userId: true, fullName: true, email: true } },
        },
      });

      // 5. Audit log
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'CLASS_SECTION_CREATE',
          status: 'success',
          payloadDetails: {
            sectionId: section.sectionId,
            subjectId: dto.subjectId,
            semesterId: dto.semesterId,
            lecturerId: dto.lecturerId,
          },
        },
      });

      this.logger.log(`Admin ${adminId} created class section ${section.sectionId}`);
      return this.mapSection(section);
    });
  }

  // ── List Sections ──────────────────────────────────────────────────────────

  async listSections(
    query: ClassSectionQueryDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<PaginatedClassSectionResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    // Build where clause — role-based scope overrides client params
    const where: any = {};

    if (actorRole === 'lecturer') {
      // Force scope to own sections regardless of any query param
      where.lecturerId = actorId;
    } else if (actorRole === 'student') {
      // Force scope to enrolled sections
      where.enrollments = { some: { studentId: actorId } };
    } else {
      // Admin: respect optional client filters
      if (query.lecturerId) where.lecturerId = query.lecturerId;
    }

    // Shared optional filters (applied for all roles)
    if (query.semesterId) where.semesterId = query.semesterId;
    if (query.subjectId) where.subjectId = query.subjectId;
    if (query.search) {
      where.subject = {
        OR: [
          { code: { contains: query.search, mode: 'insensitive' } },
          { name: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    const [sections, total] = await this.prisma.$transaction([
      this.prisma.classSection.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          subject: { select: { subjectId: true, code: true, name: true, credit: true } },
          semester: {
            select: {
              semesterId: true,
              semesterName: true,
              code: true,
              isActive: true,
            },
          },
          lecturer: { select: { userId: true, fullName: true, email: true } },
        },
      }),
      this.prisma.classSection.count({ where }),
    ]);

    const data = sections.map((s) => this.mapSection(s));
    const meta: PaginationMetaDto = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
    return new PaginatedClassSectionResponseDto(data, meta);
  }

  // ── Get Section by ID ──────────────────────────────────────────────────────

  async getSectionById(
    sectionId: string,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<ClassSectionDetailResponseDto> {
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId },
      include: {
        subject: { select: { subjectId: true, code: true, name: true, credit: true } },
        semester: {
          select: {
            semesterId: true,
            semesterName: true,
            code: true,
            isActive: true,
          },
        },
        lecturer: { select: { userId: true, fullName: true, email: true } },
        sectionSchedules: {
          include: { room: { select: { room: true } } },
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
        enrollments: { select: { enrollmentId: true } },
      },
    });
    if (!section) throw new NotFoundException(`Class section ${sectionId} not found.`);

    // Ownership check
    if (actorRole === 'lecturer' && section.lecturerId !== actorId) {
      throw new ForbiddenException('You do not have access to this class section.');
    }
    if (actorRole === 'student') {
      const enrolled = section.enrollments.some((e: any) => true); // We loaded all enrollments
      // Re-query scoped enrollment to check
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { sectionId, studentId: actorId },
      });
      if (!enrollment) {
        throw new ForbiddenException('You are not enrolled in this class section.');
      }
    }

    const schedules = section.sectionSchedules.map((ss: any) => ({
      scheduleId: ss.scheduleId,
      roomId: ss.roomId,
      roomCode: ss.room.room,
      dayOfWeek: ss.dayOfWeek,
      startTime: ss.startTime,
      endTime: ss.endTime,
      startDate: ss.startDate,
      endDate: ss.endDate,
    }));

    return new ClassSectionDetailResponseDto({
      sectionId: section.sectionId,
      subject: section.subject,
      semester: section.semester as any,
      lecturer: section.lecturer,
      createdAt: section.createdAt,
      updatedAt: section.updatedAt,
      schedules,
      enrollmentCount: section.enrollments.length,
    });
  }

  // ── Update Section ─────────────────────────────────────────────────────────

  async updateSection(
    sectionId: string,
    dto: UpdateClassSectionDto,
    actorId: string,
    actorRole: 'admin' | 'lecturer' | 'student',
  ): Promise<ClassSectionResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.classSection.findUnique({
        where: { sectionId },
        include: {
          semester: true,
          sectionSchedules: { select: { scheduleId: true } },
        },
      });
      if (!existing) throw new NotFoundException(`Class section ${sectionId} not found.`);

      // Ownership check
      if (actorRole === 'lecturer') {
        if (existing.lecturerId !== actorId) {
          throw new ForbiddenException('You do not have permission to update this section.');
        }
        // Lecturer may not change lecturerId
        if (dto.lecturerId !== undefined) {
          throw new ForbiddenException('Lecturer role cannot change the assigned lecturer.');
        }
      }

      // Validate new subject if provided
      if (dto.subjectId !== undefined) {
        const subject = await tx.subject.findUnique({ where: { subjectId: dto.subjectId } });
        if (!subject) throw new NotFoundException(`Subject ${dto.subjectId} not found.`);
        if (!subject.isActive) {
          throw new BadRequestException(`Subject "${subject.code}" is not active.`);
        }
      }

      // Validate new semester if provided
      if (dto.semesterId !== undefined) {
        const semester = await tx.semester.findUnique({ where: { semesterId: dto.semesterId } });
        if (!semester) throw new NotFoundException(`Semester ${dto.semesterId} not found.`);
      }

      // Validate new lecturer if provided (Admin only path)
      if (dto.lecturerId !== undefined) {
        const newLecturer = await tx.user.findUnique({
          where: { userId: dto.lecturerId },
          include: { role: { select: { roleName: true } } },
        });
        if (!newLecturer) throw new NotFoundException(`User ${dto.lecturerId} not found.`);
        if (!newLecturer.isActive) {
          throw new BadRequestException(`User "${newLecturer.username}" is not active.`);
        }
        if (newLecturer.role.roleName !== 'lecturer') {
          throw new BadRequestException(
            `User "${newLecturer.username}" does not have the "lecturer" role.`,
          );
        }

        // Re-validate ALL existing schedules against new lecturer's timetable
        if (existing.sectionSchedules.length > 0) {
          const existingSchedules = await tx.sectionSchedule.findMany({
            where: { sectionId },
          });
          for (const sched of existingSchedules) {
            const conflicts = await tx.sectionSchedule.findMany({
              where: {
                dayOfWeek: sched.dayOfWeek,
                startDate: { lte: sched.endDate },
                endDate: { gte: sched.startDate },
                startTime: { lt: sched.endTime },
                endTime: { gt: sched.startTime },
                NOT: { sectionId }, // exclude all schedules of this section
                section: { lecturerId: dto.lecturerId },
              },
              include: {
                section: {
                  include: {
                    subject: { select: { code: true } },
                    lecturer: { select: { fullName: true } },
                  },
                },
              },
            });
            if (conflicts.length > 0) {
              throw new ConflictException(
                `Changing lecturer would create schedule conflicts on ${sched.dayOfWeek}. ` +
                  `Resolve existing schedule conflicts before reassigning this section.`,
              );
            }
          }
        }
      }

      // Update section
      const updated = await tx.classSection.update({
        where: { sectionId },
        data: {
          ...(dto.subjectId !== undefined && { subjectId: dto.subjectId }),
          ...(dto.semesterId !== undefined && { semesterId: dto.semesterId }),
          ...(dto.lecturerId !== undefined && { lecturerId: dto.lecturerId }),
          updatedAt: new Date(),
        },
        include: {
          subject: { select: { subjectId: true, code: true, name: true, credit: true } },
          semester: {
            select: {
              semesterId: true,
              semesterName: true,
              code: true,
              isActive: true,
            },
          },
          lecturer: { select: { userId: true, fullName: true, email: true } },
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          actorId,
          actionType: 'CLASS_SECTION_UPDATE',
          status: 'success',
          payloadDetails: {
            sectionId,
            updatedFields: Object.keys(dto).filter((k) => (dto as any)[k] !== undefined),
          },
        },
      });

      this.logger.log(`Actor ${actorId} updated class section ${sectionId}`);
      return this.mapSection(updated);
    });
  }

  // ── Delete Section ─────────────────────────────────────────────────────────

  async deleteSection(
    sectionId: string,
    adminId: string,
  ): Promise<DeleteClassSectionResponseDto> {
    const section = await this.prisma.classSection.findUnique({ where: { sectionId } });
    if (!section) throw new NotFoundException(`Class section ${sectionId} not found.`);

    // Pre-check: enrollments (would CASCADE but we guard explicitly for clarity)
    const enrollmentCount = await this.prisma.enrollment.count({ where: { sectionId } });
    if (enrollmentCount > 0) {
      throw new ConflictException(
        `Cannot delete class section — ${enrollmentCount} student(s) are enrolled. ` +
          `Unenroll all students first.`,
      );
    }

    // Pre-check: class_session rows (via section_schedule cascade chain)
    const sessionCount = await this.prisma.classSession.count({
      where: { schedule: { sectionId } },
    });
    if (sessionCount > 0) {
      throw new ConflictException(
        `Cannot delete class section — ${sessionCount} historical attendance session(s) exist.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.classSection.delete({ where: { sectionId } });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'CLASS_SECTION_DELETE',
          status: 'success',
          payloadDetails: {
            deletedSectionId: sectionId,
            subjectId: section.subjectId,
            semesterId: section.semesterId,
          },
        },
      });
    });

    this.logger.log(`Admin ${adminId} deleted class section ${sectionId}`);
    return { message: 'Class section permanently deleted.', deletedSectionId: sectionId };
  }

  // ── Private: mapper ────────────────────────────────────────────────────────

  private mapSection(s: any): ClassSectionResponseDto {
    return new ClassSectionResponseDto({
      sectionId: s.sectionId,
      subject: {
        subjectId: s.subject.subjectId,
        code: s.subject.code,
        name: s.subject.name,
        credit: s.subject.credit,
      },
      semester: {
        semesterId: s.semester.semesterId,
        semesterName: s.semester.semesterName,
        code: s.semester.code ?? null,
        isActive: s.semester.isActive,
      },
      lecturer: {
        userId: s.lecturer.userId,
        fullName: s.lecturer.fullName,
        email: s.lecturer.email,
      },
      createdAt: s.createdAt ?? null,
      updatedAt: s.updatedAt ?? null,
    });
  }
}
