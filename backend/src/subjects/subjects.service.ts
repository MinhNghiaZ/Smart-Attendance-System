import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateSubjectDto } from './dto/create-subject.dto';
import { UpdateSubjectDto } from './dto/update-subject.dto';
import { SubjectQueryDto } from './dto/subject-query.dto';
import {
  DeleteSubjectResponseDto,
  PaginatedSubjectResponseDto,
  PaginationMetaDto,
  SubjectResponseDto,
} from './dto/subject-response.dto';

/**
 * SubjectsService — Admin CRUD for subject management.
 *
 * - Code uniqueness enforced at application layer (409 Conflict) before DB.
 * - DELETE is pre-checked against class_section (onDelete: Restrict) to return
 *   a clean 409 instead of a raw DB P2003 error.
 */
@Injectable()
export class SubjectsService {
  private readonly logger = new Logger(SubjectsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Create Subject ─────────────────────────────────────────────────────────

  async createSubject(
    dto: CreateSubjectDto,
    adminId: string,
  ): Promise<SubjectResponseDto> {
    if (dto.credit <= 0) {
      throw new BadRequestException('credit must be greater than 0');
    }

    const subject = await this.prisma.$transaction(async (tx) => {
      let created: any;
      try {
        created = await tx.subject.create({
          data: {
            code: dto.code,
            name: dto.name,
            credit: dto.credit,
            description: dto.description ?? null,
            isActive: dto.isActive ?? true,
            createdBy: adminId,
            updatedBy: adminId,
          },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') {
          throw new ConflictException(
            `A subject with code '${dto.code}' already exists.`,
          );
        }
        throw err;
      }

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'SUBJECT_CREATE',
          status: 'success',
          payloadDetails: {
            subjectId: created.subjectId,
            code: dto.code,
            name: dto.name,
          },
        },
      });

      return created;
    });

    this.logger.log(
      `Admin ${adminId} created subject ${subject.subjectId} (${dto.code})`,
    );
    return this.mapSubject(subject);
  }

  // ── List Subjects ─────────────────────────────────────────────────────────

  async listSubjects(
    query: SubjectQueryDto,
  ): Promise<PaginatedSubjectResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const where: any = {};
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { name: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [subjects, total] = await this.prisma.$transaction([
      this.prisma.subject.findMany({
        where,
        include: {
          _count: {
            select: { classSections: true },
          },
        },
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      this.prisma.subject.count({ where }),
    ]);

    const data = subjects.map((s) => this.mapSubject(s));
    const meta: PaginationMetaDto = {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };

    return new PaginatedSubjectResponseDto(data, meta);
  }

  // ── Get Subject by ID ─────────────────────────────────────────────────────

  async getSubjectById(subjectId: string): Promise<SubjectResponseDto> {
    const subject = await this.prisma.subject.findUnique({
      where: { subjectId },
    });
    if (!subject) {
      throw new NotFoundException(`Subject ${subjectId} not found.`);
    }
    return this.mapSubject(subject);
  }

  // ── Update Subject ─────────────────────────────────────────────────────────

  async updateSubject(
    subjectId: string,
    dto: UpdateSubjectDto,
    adminId: string,
  ): Promise<SubjectResponseDto> {
    const existing = await this.prisma.subject.findUnique({
      where: { subjectId },
    });
    if (!existing) {
      throw new NotFoundException(`Subject ${subjectId} not found.`);
    }

    if (dto.credit !== undefined && dto.credit <= 0) {
      throw new BadRequestException('credit must be greater than 0');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let subject: any;
      try {
        subject = await tx.subject.update({
          where: { subjectId },
          data: {
            ...(dto.code !== undefined && { code: dto.code }),
            ...(dto.name !== undefined && { name: dto.name }),
            ...(dto.credit !== undefined && { credit: dto.credit }),
            ...(dto.description !== undefined && {
              description: dto.description,
            }),
            ...(dto.isActive !== undefined && { isActive: dto.isActive }),
            updatedBy: adminId,
          },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') {
          throw new ConflictException(
            `A subject with code '${dto.code}' already exists.`,
          );
        }
        throw err;
      }

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'SUBJECT_UPDATE',
          status: 'success',
          payloadDetails: {
            subjectId,
            updatedFields: Object.keys(dto).filter(
              (k) => (dto as any)[k] !== undefined,
            ),
          },
        },
      });

      return subject;
    });

    this.logger.log(`Admin ${adminId} updated subject ${subjectId}`);
    return this.mapSubject(updated);
  }

  // ── Delete Subject ─────────────────────────────────────────────────────────

  async deleteSubject(
    subjectId: string,
    adminId: string,
  ): Promise<DeleteSubjectResponseDto> {
    const subject = await this.prisma.subject.findUnique({
      where: { subjectId },
    });
    if (!subject) {
      throw new NotFoundException(`Subject ${subjectId} not found.`);
    }

    // Pre-check: class_section references (onDelete: Restrict)
    const sectionCount = await this.prisma.classSection.count({
      where: { subjectId },
    });
    if (sectionCount > 0) {
      throw new ConflictException(
        `Cannot delete subject '${subject.code}' — it is referenced by ${sectionCount} class section(s). ` +
          `Deactivate the subject (isActive=false) instead.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.subject.delete({ where: { subjectId } });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          actionType: 'SUBJECT_DELETE',
          status: 'success',
          payloadDetails: { deletedSubjectId: subjectId, code: subject.code },
        },
      });
    });

    this.logger.log(
      `Admin ${adminId} deleted subject ${subjectId} (${subject.code})`,
    );
    return {
      message: 'Subject permanently deleted.',
      deletedSubjectId: subjectId,
    };
  }

  // ── Private: mapper ────────────────────────────────────────────────────────

  private mapSubject(s: any): SubjectResponseDto {
    return new SubjectResponseDto({
      subjectId: s.subjectId,
      code: s.code,
      name: s.name,
      credit: s.credit,
      description: s.description ?? null,
      isActive: s.isActive,
      sectionsCount: s._count?.classSections ?? s.sectionsCount ?? 0,
      createdAt: s.createdAt ?? null,
      updatedAt: s.updatedAt ?? null,
    });
  }
}
