import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { PasswordService } from './password.service';
import { CreateStudentAccountDto } from '../dto/create-student-account.dto';
import {
  CreateStudentAccountResponseDto,
  ResetPasswordResponseDto,
} from '../dto/user-response.dto';

/**
 * StudentAccountsService — Lecturer Student-Account Management.
 *
 * Authorization:
 *   All methods require @Roles('lecturer') enforced at the controller level.
 *   Additional service-level ownership checks verify the lecturer-to-student
 *   relationship before any write operation proceeds.
 *
 * Ownership model (from plan):
 *   ClassSection.lecturerId = req.user.sub
 *     → Enrollment.sectionId = ClassSection.sectionId
 *       → Enrollment.studentId = targetStudentId
 *
 * Password handling:
 *   Lecturers never supply passwords — the server always auto-generates a
 *   temporary password and returns it in the response.
 */
@Injectable()
export class StudentAccountsService {
  private readonly logger = new Logger(StudentAccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly passwords: PasswordService,
  ) {}

  // ── Create Student Account ──────────────────────────────────────────────────

  /**
   * Create a new student user account for a lecturer's own class section.
   *
   * Transaction steps:
   *  1. Verify section ownership (lecturerId on ClassSection matches caller).
   *  2. Create User (student role, auto-generated password, mustChangePassword=true).
   *  3. Create StudentProfile (Task 9 biometric registration prerequisite).
   *  4. Create Enrollment linking student to section.
   *  5. Write AuditLog.
   *
   * @param dto         CreateStudentAccountDto from request body.
   * @param lecturerId  UUID of the authenticated lecturer (from JWT payload).
   */
  async createStudentAccount(
    dto: CreateStudentAccountDto,
    lecturerId: string,
  ): Promise<CreateStudentAccountResponseDto> {
    // ── Ownership check ───────────────────────────────────────────────────────
    const section = await this.prisma.classSection.findUnique({
      where: { sectionId: dto.sectionId },
    });

    if (!section) {
      throw new NotFoundException('Class section not found.');
    }
    if (section.lecturerId !== lecturerId) {
      throw new ForbiddenException('Lecturer does not own this class section.');
    }

    // ── Resolve student role ──────────────────────────────────────────────────
    const studentRole = await this.prisma.role.findUnique({
      where: { roleName: 'student' },
    });
    if (!studentRole) {
      throw new NotFoundException("Role 'student' not found in the database.");
    }

    // ── Generate temporary password ───────────────────────────────────────────
    const tempPassword = this.passwords.generateTemporaryPassword();
    const hashedPassword = await this.passwords.hashPassword(tempPassword);

    // ── Atomic transaction ────────────────────────────────────────────────────
    const student = await this.prisma.$transaction(async (tx) => {
      let newUser: any;
      try {
        newUser = await tx.user.create({
          data: {
            username: dto.username,
            email: dto.email,
            fullName: dto.fullName,
            password: hashedPassword,
            roleId: studentRole.roleId,
            mustChangePassword: true,
            createdBy: lecturerId,
            updatedBy: lecturerId,
          },
        });
      } catch (err: any) {
        const { ConflictException: CE } = await import('@nestjs/common');
        if (err?.code === 'P2002') {
          const fields: string[] = err?.meta?.target ?? [];
          throw new CE(
            `A user with this ${fields.join(' and ')} already exists.`,
          );
        }
        throw err;
      }

      // Task 9 prerequisite: StudentProfile must exist before face registration.
      await tx.studentProfile.create({ data: { studentId: newUser.userId } });

      // Enroll student in the lecturer's section.
      await tx.enrollment.create({
        data: { studentId: newUser.userId, sectionId: dto.sectionId },
      });

      await tx.auditLog.create({
        data: {
          actorId: lecturerId,
          actionType: 'STUDENT_ACCOUNT_CREATE',
          status: 'success',
          payloadDetails: {
            studentId: newUser.userId,
            sectionId: dto.sectionId,
            username: newUser.username,
          },
        },
      });

      return newUser;
    });

    this.logger.log(
      `Lecturer ${lecturerId} created student account ${student.userId} (${student.username}) for section ${dto.sectionId}.`,
    );

    return {
      studentId: student.userId,
      username: student.username,
      email: student.email,
      fullName: student.fullName,
      sectionId: dto.sectionId,
      temporaryPassword: tempPassword,
      mustChangePassword: true,
    };
  }

  // ── Reset Student Password ──────────────────────────────────────────────────

  /**
   * Reset a student's password, verifying the lecturer-student ownership chain:
   *   Enrollment.studentId = studentId AND
   *   ClassSection.lecturerId = lecturerId (via Enrollment.sectionId)
   *
   * @param studentId   UUID of the student whose password is to be reset.
   * @param lecturerId  UUID of the authenticated lecturer.
   */
  async resetStudentPassword(
    studentId: string,
    lecturerId: string,
  ): Promise<ResetPasswordResponseDto> {
    // ── Ownership check via join chain ────────────────────────────────────────
    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId,
        section: { lecturerId },
      },
    });

    if (!enrollment) {
      throw new ForbiddenException(
        'Lecturer is not assigned to any section containing this student.',
      );
    }

    // ── Verify student exists and is a student ────────────────────────────────
    const student = await this.prisma.user.findUnique({
      where: { userId: studentId },
      include: { role: true },
    });

    if (!student) throw new NotFoundException('Student not found.');
    if (student.role.roleName !== 'student') {
      throw new ForbiddenException('Target user is not a student.');
    }

    // ── Generate and hash temporary password ──────────────────────────────────
    const tempPassword = this.passwords.generateTemporaryPassword();
    const hashedPassword = await this.passwords.hashPassword(tempPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { userId: studentId },
        data: {
          password: hashedPassword,
          mustChangePassword: true,
          passwordChangedAt: new Date(),
          updatedBy: lecturerId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: lecturerId,
          actionType: 'PASSWORD_RESET',
          status: 'success',
          payloadDetails: {
            targetUserId: studentId,
            resetByRole: 'lecturer',
          },
        },
      });
    });

    // Revoke the student's active refresh-token session immediately.
    await this.redis.del(`rt_fingerprint:${studentId}`);

    this.logger.log(
      `Lecturer ${lecturerId} reset password for student ${studentId} — RT session purged.`,
    );

    return {
      message: 'Student password reset successfully.',
      userId: studentId,
      temporaryPassword: tempPassword,
      mustChangePassword: true,
    };
  }
}
