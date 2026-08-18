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
import { CreateSubjectDto } from './dto/create-subject.dto';
import { UpdateSubjectDto } from './dto/update-subject.dto';
import { SubjectQueryDto } from './dto/subject-query.dto';
import {
  DeleteSubjectResponseDto,
  PaginatedSubjectResponseDto,
  SubjectResponseDto,
} from './dto/subject-response.dto';
import { SubjectsService } from './subjects.service';

/**
 * SubjectsController — Admin Subject Management (CRUD).
 *
 * All endpoints require @Roles('admin').
 * DELETE returns 409 Conflict if the subject is referenced by any class_section.
 */
@ApiBearerAuth('bearer')
@ApiTags('Admin — Subject Management')
@Controller('subjects')
@Roles('admin')
export class SubjectsController {
  constructor(private readonly subjectsService: SubjectsService) {}

  // ── POST /subjects ───────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Create a new subject',
    description:
      'Creates a subject with unique code and positive credit units. ' +
      'credit must be > 0 (enforced at API level and via DB CHECK constraint).',
  })
  @ApiResponse({
    status: 201,
    description: 'Subject created',
    type: SubjectResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error (e.g. credit <= 0)',
  })
  @ApiResponse({ status: 409, description: 'Subject code already exists' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createSubject(
    @Body() dto: CreateSubjectDto,
    @Req() req: Request,
  ): Promise<SubjectResponseDto> {
    return this.subjectsService.createSubject(dto, req.user!.sub);
  }

  // ── GET /subjects ────────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] List subjects (paginated, filtered, sorted)',
    description:
      'Returns paginated list. Supports search by code/name and isActive filter.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated subject list',
    type: PaginatedSubjectResponseDto,
  })
  @Get()
  async listSubjects(
    @Query() query: SubjectQueryDto,
  ): Promise<PaginatedSubjectResponseDto> {
    return this.subjectsService.listSubjects(query);
  }

  // ── GET /subjects/:id ────────────────────────────────────────────────────────

  @ApiOperation({ summary: '[Admin] Get subject details by ID' })
  @ApiParam({ name: 'id', description: 'Subject UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Subject detail',
    type: SubjectResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Subject not found' })
  @Get(':id')
  async getSubjectById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SubjectResponseDto> {
    return this.subjectsService.getSubjectById(id);
  }

  // ── PATCH /subjects/:id ──────────────────────────────────────────────────────

  @ApiOperation({ summary: '[Admin] Update subject details' })
  @ApiParam({ name: 'id', description: 'Subject UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Updated subject',
    type: SubjectResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Subject not found' })
  @ApiResponse({ status: 409, description: 'Code conflict' })
  @Patch(':id')
  async updateSubject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubjectDto,
    @Req() req: Request,
  ): Promise<SubjectResponseDto> {
    return this.subjectsService.updateSubject(id, dto, req.user!.sub);
  }

  // ── DELETE /subjects/:id ─────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Delete a subject',
    description:
      'Hard-deletes a subject. Returns 409 Conflict if referenced by class_section. ' +
      'Deactivate (isActive=false) instead to preserve historical data.',
  })
  @ApiParam({ name: 'id', description: 'Subject UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Subject deleted',
    type: DeleteSubjectResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Subject has active class sections',
  })
  @Delete(':id')
  async deleteSubject(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeleteSubjectResponseDto> {
    return this.subjectsService.deleteSubject(id, req.user!.sub);
  }
}
