import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CreateStudentAccountDto } from '../dto/create-student-account.dto';
import {
  CreateStudentAccountResponseDto,
  ResetPasswordResponseDto,
} from '../dto/user-response.dto';
import { StudentAccountsService } from '../services/student-accounts.service';

/**
 * StudentAccountsController — Lecturer Student-Account Management.
 *
 * All endpoints require @Roles('lecturer').
 *
 * Ownership enforcement (service layer):
 *   - POST /students/accounts: lecturer must own the target class section.
 *   - POST /students/:studentId/reset-password: student must be enrolled in
 *     at least one section taught by the requesting lecturer.
 */
@ApiBearerAuth('bearer')
@ApiTags('Lecturer — Student Account Management')
@Controller('students')
@Roles('lecturer')
export class StudentAccountsController {
  constructor(
    private readonly studentAccountsService: StudentAccountsService,
  ) {}

  // ── POST /students/accounts ─────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Lecturer] Create a new student account',
    description:
      'Creates a student User, StudentProfile (Task 9 biometric prerequisite), and Enrollment ' +
      'in a single atomic transaction. The lecturer must own the target class section (sectionId). ' +
      'A temporary password is always auto-generated and returned in temporaryPassword.',
  })
  @ApiResponse({
    status: 201,
    description: 'Student account created',
    type: CreateStudentAccountResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Lecturer does not own the target section',
  })
  @ApiResponse({ status: 409, description: 'Username or email already exists' })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('accounts')
  @HttpCode(HttpStatus.CREATED)
  async createStudentAccount(
    @Body() dto: CreateStudentAccountDto,
    @Req() req: Request,
  ): Promise<CreateStudentAccountResponseDto> {
    return this.studentAccountsService.createStudentAccount(dto, req.user!.sub);
  }

  // ── POST /students/:studentId/reset-password ────────────────────────────────

  @ApiOperation({
    summary: '[Lecturer] Reset a student password',
    description:
      'Resets the password of a student enrolled in at least one section taught by this lecturer. ' +
      'Ownership is verified by the join chain: ClassSection.lecturerId → Enrollment → Student. ' +
      'A temporary password is always auto-generated (lecturers cannot supply a custom password). ' +
      "mustChangePassword is set to true and the student's Redis refresh-token session is immediately revoked.",
  })
  @ApiParam({
    name: 'studentId',
    description: 'Student user UUID',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Password reset successfully',
    type: ResetPasswordResponseDto,
  })
  @ApiResponse({
    status: 403,
    description:
      'Lecturer is not assigned to any section containing this student',
  })
  @ApiResponse({ status: 404, description: 'Student not found' })
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post(':studentId/reset-password')
  @HttpCode(HttpStatus.OK)
  async resetStudentPassword(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Req() req: Request,
  ): Promise<ResetPasswordResponseDto> {
    return this.studentAccountsService.resetStudentPassword(
      studentId,
      req.user!.sub,
    );
  }
}
