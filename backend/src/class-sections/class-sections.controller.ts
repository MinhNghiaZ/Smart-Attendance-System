import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { ClassSectionsService } from './class-sections.service';
import { CreateClassSectionDto } from './dto/create-class-section.dto';
import { UpdateClassSectionDto } from './dto/update-class-section.dto';
import { ClassSectionQueryDto } from './dto/class-section-query.dto';
import {
  ClassSectionDetailResponseDto,
  ClassSectionResponseDto,
  DeleteClassSectionResponseDto,
  PaginatedClassSectionResponseDto,
} from './dto/class-section-response.dto';
import { SectionSchedulesService } from '../section-schedules/section-schedules.service';
import { SectionScheduleResponseDto } from '../section-schedules/dto/section-schedule-response.dto';
import { SessionListQueryDto } from './dto/session-list-query.dto';
import { PaginatedClassSessionResponseDto } from './dto/session-response.dto';
import { EnrolledStudentsQueryDto } from './dto/enrolled-students-query.dto';
import {
  BatchEnrollResultDto,
  PaginatedEnrolledStudentResponseDto,
  UnenrollResultDto,
} from './dto/enrolled-students-response.dto';
import { BatchEnrollStudentsDto } from './dto/enroll-students.dto';

/**
 * ClassSectionsController — CRUD for class_section.
 *
 * Role access per endpoint:
 *   POST   /class-sections        → Admin only
 *   GET    /class-sections        → Admin, Lecturer, Student
 *   GET    /class-sections/:id    → Admin, Lecturer, Student
 *   PATCH  /class-sections/:id    → Admin, Lecturer
 *   DELETE /class-sections/:id    → Admin only
 *
 * Ownership enforcement and role-based query scoping happen in ClassSectionsService.
 */
@ApiBearerAuth('bearer')
@ApiTags('Class Sections')
@Controller('class-sections')
export class ClassSectionsController {
  constructor(
    private readonly classSectionsService: ClassSectionsService,
    private readonly sectionSchedulesService: SectionSchedulesService,
  ) {}

  // ── POST /class-sections ───────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Create a new class section',
    description:
      'Creates a class section linking a subject, semester, and lecturer. ' +
      'subjectId must reference an active subject. lecturerId must reference an active user with role "lecturer".',
  })
  @ApiResponse({
    status: 201,
    description: 'Class section created',
    type: ClassSectionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error (inactive subject/lecturer, wrong role)',
  })
  @ApiResponse({
    status: 404,
    description: 'Subject, semester, or lecturer not found',
  })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles('admin')
  async createSection(
    @Body() dto: CreateClassSectionDto,
    @Req() req: Request,
  ): Promise<ClassSectionResponseDto> {
    return this.classSectionsService.createSection(dto, req.user!.sub);
  }

  // ── GET /class-sections ────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer|Student] List class sections (paginated)',
    description:
      'Admin: full access with optional filters. ' +
      'Lecturer: auto-scoped to assigned sections (client lecturerId param is ignored). ' +
      'Student: auto-scoped to enrolled sections.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated class section list',
    type: PaginatedClassSectionResponseDto,
  })
  @Get()
  @Roles('admin', 'lecturer', 'student')
  async listSections(
    @Query() query: ClassSectionQueryDto,
    @Req() req: Request,
  ): Promise<PaginatedClassSectionResponseDto> {
    return this.classSectionsService.listSections(
      query,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── GET /class-sections/:id ────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer|Student] Get class section detail by ID',
    description:
      'Returns full section detail including schedules and enrollment count. ' +
      'Lecturer/Student ownership/enrollment is verified in the service.',
  })
  @ApiParam({ name: 'id', description: 'Class section UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Class section detail',
    type: ClassSectionDetailResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Access denied (not assigned or not enrolled)',
  })
  @ApiResponse({ status: 404, description: 'Class section not found' })
  @Get(':id')
  @Roles('admin', 'lecturer', 'student')
  async getSectionById(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<ClassSectionDetailResponseDto> {
    return this.classSectionsService.getSectionById(
      id,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── PATCH /class-sections/:id ──────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] Update a class section',
    description:
      'Lecturer: can update subjectId/semesterId only on own sections. Cannot change lecturerId. ' +
      'Admin: can update any field including lecturerId (triggers schedule re-validation).',
  })
  @ApiParam({ name: 'id', description: 'Class section UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Updated class section',
    type: ClassSectionResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: 'Access denied or forbidden field update',
  })
  @ApiResponse({ status: 404, description: 'Class section not found' })
  @ApiResponse({
    status: 409,
    description: 'Lecturer change would create schedule conflicts',
  })
  @Patch(':id')
  @Roles('admin', 'lecturer')
  async updateSection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClassSectionDto,
    @Req() req: Request,
  ): Promise<ClassSectionResponseDto> {
    return this.classSectionsService.updateSection(
      id,
      dto,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── DELETE /class-sections/:id ─────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Delete a class section',
    description:
      'Hard-deletes a class section. Returns 409 if active enrollments or historical sessions exist. ' +
      'Unenroll all students and remove sessions before deletion.',
  })
  @ApiParam({ name: 'id', description: 'Class section UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Class section deleted',
    type: DeleteClassSectionResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Section has active enrollments or historical sessions',
  })
  @Delete(':id')
  @Roles('admin')
  async deleteSection(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeleteClassSectionResponseDto> {
    return this.classSectionsService.deleteSection(id, req.user!.sub);
  }

  // ── GET /class-sections/:sectionId/schedules ───────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer|Student] List schedules for a class section',
    description:
      'Returns all schedule slots for the given section. ' +
      'Lecturer: must own the section. Student: must be enrolled.',
  })
  @ApiParam({
    name: 'sectionId',
    description: 'Class section UUID',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Schedule list',
    type: [SectionScheduleResponseDto],
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Class section not found' })
  @Get(':sectionId/schedules')
  @Roles('admin', 'lecturer', 'student')
  async getSchedulesBySection(
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Req() req: Request,
  ): Promise<SectionScheduleResponseDto[]> {
    return this.sectionSchedulesService.getSchedulesBySection(
      sectionId,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── GET /class-sections/:id/sessions ─────────────────────────────────────

  @ApiOperation({
    summary:
      '[Admin|Lecturer|Student] List class sessions for a section with attendance summary',
    description:
      'Returns paginated class sessions. Each session includes attendance summary counts. ' +
      'Lecturer: must own the section. Student: must be enrolled.',
  })
  @ApiParam({ name: 'id', description: 'Class section UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Paginated session list',
    type: PaginatedClassSessionResponseDto,
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Class section not found' })
  @Get(':id/sessions')
  @Roles('admin', 'lecturer', 'student')
  async getSectionSessions(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: SessionListQueryDto,
    @Req() req: Request,
  ): Promise<PaginatedClassSessionResponseDto> {
    return this.classSectionsService.getSectionSessions(
      id,
      query,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── GET /class-sections/:id/students ─────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] List enrolled students with attendance stats',
    description:
      'Returns paginated list of enrolled students with per-student attendance rates. ' +
      'Lecturer: must own the section.',
  })
  @ApiParam({ name: 'id', description: 'Class section UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Paginated enrolled students list',
    type: PaginatedEnrolledStudentResponseDto,
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Class section not found' })
  @Get(':id/students')
  @Roles('admin', 'lecturer')
  async getSectionStudents(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: EnrolledStudentsQueryDto,
    @Req() req: Request,
  ): Promise<PaginatedEnrolledStudentResponseDto> {
    return this.classSectionsService.getSectionStudents(
      id,
      query,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── POST /class-sections/:id/enrollments ─────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] Batch enroll students into a class section',
    description:
      'Enrolls one or more students (max 200 per request). Already-enrolled students are silently skipped. ' +
      'All studentIds must reference active users with role "student".',
  })
  @ApiParam({ name: 'id', description: 'Class section UUID', type: String })
  @ApiResponse({
    status: 201,
    description: 'Enrollment result',
    type: BatchEnrollResultDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid student IDs or non-student users',
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Section or students not found' })
  @Post(':id/enrollments')
  @HttpCode(HttpStatus.CREATED)
  @Roles('admin', 'lecturer')
  async enrollStudents(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BatchEnrollStudentsDto,
    @Req() req: Request,
  ): Promise<BatchEnrollResultDto> {
    return this.classSectionsService.enrollStudents(
      id,
      dto,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── DELETE /class-sections/:id/enrollments/:studentId ───────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] Unenroll a student from a class section',
    description:
      'Removes a student enrollment. Returns 409 if the student has finalized attendance records ' +
      '(present, late, absent, excused). Only enrollments with no finalized records can be removed.',
  })
  @ApiParam({ name: 'id', description: 'Class section UUID', type: String })
  @ApiParam({
    name: 'studentId',
    description: 'Student user UUID',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Enrollment removed',
    type: UnenrollResultDto,
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Enrollment not found' })
  @ApiResponse({
    status: 409,
    description: 'Student has finalized attendance records',
  })
  @Delete(':id/enrollments/:studentId')
  @Roles('admin', 'lecturer')
  async unenrollStudent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Req() req: Request,
  ): Promise<UnenrollResultDto> {
    return this.classSectionsService.unenrollStudent(
      id,
      studentId,
      req.user!.sub,
      req.user!.role,
    );
  }
}
