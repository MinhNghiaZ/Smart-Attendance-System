import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateSemesterDto } from './dto/create-semester.dto';
import { UpdateSemesterDto } from './dto/update-semester.dto';
import { UpdateSemesterStatusDto } from './dto/update-semester-status.dto';
import { SemesterQueryDto } from './dto/semester-query.dto';
import {
  DeleteSemesterResponseDto,
  PaginatedSemesterResponseDto,
  PaginationMetaDto,
  SemesterResponseDto,
  SemesterStatus,
} from './dto/semester-response.dto';

/**
 * SemestersService — Admin CRUD for semester management.
 *
 * Key decisions:
 *  - Single active semester: PATCH /semesters/:id/status with isActive=true
 *    atomically deactivates all other semesters in the same transaction.
 *  - Date range invariant (end > start) is enforced at service layer and via
 *    a DB CHECK constraint (`semester_date_check`).
 *  - DELETE pre-checks class_section references to return 409 instead of P2003.
 *  - Lifecycle status (active/upcoming/closed/inactive) is a computed field
 *    derived from isActive + date range — no separate status column needed.
 */
@Injectable()
export class SemestersService {
  private readonly logger = new Logger(SemestersService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Create Semester ─────────────────────────────────────────────────────────

  async createSemester(
    dto: CreateSemesterDto,
    adminId: string,
  ): Promise<SemesterResponseDto> {
    const startDate = new Date(dto.semesterStartDate);
    const endDate = new Date(dto.semesterEndDate);

    if (endDate <= startDate) {
      throw new BadRequestException(
        'semesterEndDate must be after semesterStartDate.',
      );
    }

    const semester = await this.prisma.$transaction(async (tx) => {
      let created: any;
      try {
        created = await tx.semester.create({
          data: {
            code: dto.code ?? null,
            semesterName: dto.semesterName,
            semesterStartDate: startDate,
            semesterEndDate: endDate,
            isActive: dto.isActive ?? false,
            createdBy: adminId,
            updatedBy: adminId,
          },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') {
          const fields: string[] = err?.meta?.target ?? [];
          throw new ConflictException(
            `A semester with duplicate ${fields.join(' and ')} already exists.`,
          );
        }
        throw err;
      }

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'SEMESTER_CREATE',
          status: 'success',
          payloadDetails: {
            semesterId: created.semesterId,
            semesterName: dto.semesterName,
            code: dto.code ?? null,
          },
        },
      });

      return created;
    });

    this.logger.log(
      `Admin ${adminId} created semester ${semester.semesterId} (${dto.semesterName})`,
    );
    return this.mapSemester(semester);
  }

  // ── List Semesters ─────────────────────────────────────────────────────────

  async listSemesters(
    query: SemesterQueryDto,
  ): Promise<PaginatedSemesterResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'semesterStartDate';
    const sortOrder = query.sortOrder ?? 'desc';

    const where: any = {};
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search) {
      where.OR = [
        { semesterName: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [semesters, total] = await this.prisma.$transaction([
      this.prisma.semester.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.semester.count({ where }),
    ]);

    const data = semesters.map((s) => this.mapSemester(s));
    const meta: PaginationMetaDto = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };

    return new PaginatedSemesterResponseDto(data, meta);
  }

  // ── Get Semester by ID ─────────────────────────────────────────────────────

  async getSemesterById(semesterId: string): Promise<SemesterResponseDto> {
    const semester = await this.prisma.semester.findUnique({
      where: { semesterId },
    });
    if (!semester) {
      throw new NotFoundException(`Semester ${semesterId} not found.`);
    }
    return this.mapSemester(semester);
  }

  // ── Update Semester ─────────────────────────────────────────────────────────

  async updateSemester(
    semesterId: string,
    dto: UpdateSemesterDto,
    adminId: string,
  ): Promise<SemesterResponseDto> {
    const existing = await this.prisma.semester.findUnique({
      where: { semesterId },
    });
    if (!existing) {
      throw new NotFoundException(`Semester ${semesterId} not found.`);
    }

    // Date range validation
    const startDate = dto.semesterStartDate
      ? new Date(dto.semesterStartDate)
      : existing.semesterStartDate;
    const endDate = dto.semesterEndDate
      ? new Date(dto.semesterEndDate)
      : existing.semesterEndDate;

    if (endDate <= startDate) {
      throw new BadRequestException(
        'semesterEndDate must be after semesterStartDate.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let semester: any;
      try {
        semester = await tx.semester.update({
          where: { semesterId },
          data: {
            ...(dto.code !== undefined && { code: dto.code }),
            ...(dto.semesterName !== undefined && {
              semesterName: dto.semesterName,
            }),
            ...(dto.semesterStartDate !== undefined && {
              semesterStartDate: startDate,
            }),
            ...(dto.semesterEndDate !== undefined && {
              semesterEndDate: endDate,
            }),
            ...(dto.isActive !== undefined && { isActive: dto.isActive }),
            updatedBy: adminId,
          },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') {
          const fields: string[] = err?.meta?.target ?? [];
          throw new ConflictException(
            `A semester with duplicate ${fields.join(' and ')} already exists.`,
          );
        }
        throw err;
      }

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'SEMESTER_UPDATE',
          status: 'success',
          payloadDetails: {
            semesterId,
            updatedFields: Object.keys(dto).filter(
              (k) => (dto as any)[k] !== undefined,
            ),
          },
        },
      });

      return semester;
    });

    this.logger.log(`Admin ${adminId} updated semester ${semesterId}`);
    return this.mapSemester(updated);
  }

  // ── Update Semester Status (Atomic Single-Active Switch) ───────────────────

  /**
   * Activate or deactivate a semester.
   *
   * When activating (isActive=true), all OTHER active semesters are deactivated
   * in the same transaction (single-active-semester invariant).
   */
  async updateSemesterStatus(
    semesterId: string,
    dto: UpdateSemesterStatusDto,
    adminId: string,
  ): Promise<SemesterResponseDto> {
    const existing = await this.prisma.semester.findUnique({
      where: { semesterId },
    });
    if (!existing) {
      throw new NotFoundException(`Semester ${semesterId} not found.`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Step 1: If activating, deactivate all other active semesters atomically.
      if (dto.isActive) {
        await tx.semester.updateMany({
          where: {
            isActive: true,
            NOT: { semesterId },
          },
          data: {
            isActive: false,
            updatedBy: adminId,
          },
        });
      }

      // Step 2: Update the target semester status.
      const semester = await tx.semester.update({
        where: { semesterId },
        data: {
          isActive: dto.isActive,
          updatedBy: adminId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: dto.isActive
            ? 'SEMESTER_ACTIVATE'
            : 'SEMESTER_DEACTIVATE',
          status: 'success',
          payloadDetails: { semesterId, isActive: dto.isActive },
        },
      });

      return semester;
    });

    this.logger.log(
      `Admin ${adminId} ${dto.isActive ? 'activated' : 'deactivated'} semester ${semesterId}`,
    );
    return this.mapSemester(updated);
  }

  // ── Delete Semester ─────────────────────────────────────────────────────────

  async deleteSemester(
    semesterId: string,
    adminId: string,
  ): Promise<DeleteSemesterResponseDto> {
    const semester = await this.prisma.semester.findUnique({
      where: { semesterId },
    });
    if (!semester) {
      throw new NotFoundException(`Semester ${semesterId} not found.`);
    }

    // Pre-check: class_section references (onDelete: Restrict)
    const sectionCount = await this.prisma.classSection.count({
      where: { semesterId },
    });
    if (sectionCount > 0) {
      throw new ConflictException(
        `Cannot delete semester '${semester.semesterName}' — it is referenced by ${sectionCount} class section(s). ` +
          `Deactivate the semester (isActive=false) instead.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.semester.delete({ where: { semesterId } });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'SEMESTER_DELETE',
          status: 'success',
          payloadDetails: {
            deletedSemesterId: semesterId,
            semesterName: semester.semesterName,
          },
        },
      });
    });

    this.logger.log(
      `Admin ${adminId} deleted semester ${semesterId} (${semester.semesterName})`,
    );
    return {
      message: 'Semester permanently deleted.',
      deletedSemesterId: semesterId,
    };
  }

  // ── Private: mapper ────────────────────────────────────────────────────────

  private mapSemester(s: any): SemesterResponseDto {
    return new SemesterResponseDto({
      semesterId: s.semesterId,
      code: s.code ?? null,
      semesterName: s.semesterName,
      semesterStartDate: s.semesterStartDate,
      semesterEndDate: s.semesterEndDate,
      isActive: s.isActive,
      status: this.computeStatus(s),
      createdAt: s.createdAt ?? null,
      updatedAt: s.updatedAt ?? null,
    });
  }

  /**
   * Compute lifecycle status without a separate DB column.
   * - active   → isActive = true (regardless of dates)
   * - upcoming → isActive = false, now < startDate
   * - closed   → isActive = false, now > endDate
   * - inactive → isActive = false, within date range
   */
  private computeStatus(s: any): SemesterStatus {
    if (s.isActive) return 'active';
    const now = new Date();
    if (now < new Date(s.semesterStartDate)) return 'upcoming';
    if (now > new Date(s.semesterEndDate)) return 'closed';
    return 'inactive';
  }
}
