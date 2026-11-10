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
import { CreateSemesterDto } from './dto/create-semester.dto';
import { UpdateSemesterDto } from './dto/update-semester.dto';
import { UpdateSemesterStatusDto } from './dto/update-semester-status.dto';
import { SemesterQueryDto } from './dto/semester-query.dto';
import {
  DeleteSemesterResponseDto,
  PaginatedSemesterResponseDto,
  SemesterResponseDto,
} from './dto/semester-response.dto';
import { SemestersService } from './semesters.service';

/**
 * SemestersController — Admin Semester Management (CRUD).
 *
 * All endpoints require @Roles('admin').
 * PATCH /semesters/:id/status enforces the single-active-semester invariant
 * via an atomic transaction.
 */
@ApiBearerAuth('bearer')
@ApiTags('Admin — Semester Management')
@Controller('semesters')
@Roles('admin')
export class SemestersController {
  constructor(private readonly semestersService: SemestersService) {}

  // ── POST /semesters ──────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Create a new semester',
    description:
      'Creates a semester. semesterEndDate must be after semesterStartDate. ' +
      'code is optional — if omitted the semester has no code.',
  })
  @ApiResponse({
    status: 201,
    description: 'Semester created',
    type: SemesterResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Date range violation (end <= start)',
  })
  @ApiResponse({ status: 409, description: 'Duplicate code or semesterName' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createSemester(
    @Body() dto: CreateSemesterDto,
    @Req() req: Request,
  ): Promise<SemesterResponseDto> {
    return this.semestersService.createSemester(dto, req.user!.sub);
  }

  // ── GET /semesters ───────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] List semesters (paginated, filtered, sorted)',
    description:
      'Returns paginated list. Supports search by name/code and isActive filter. ' +
      'Each item includes a computed status field (active/upcoming/closed/inactive).',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated semester list',
    type: PaginatedSemesterResponseDto,
  })
  @Get()
  @Roles('admin', 'lecturer', 'student')
  async listSemesters(
    @Query() query: SemesterQueryDto,
  ): Promise<PaginatedSemesterResponseDto> {
    return this.semestersService.listSemesters(query);
  }

  // ── GET /semesters/:id ───────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer|Student] Get semester details by ID',
  })
  @ApiParam({ name: 'id', description: 'Semester UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Semester detail',
    type: SemesterResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Semester not found' })
  @Get(':id')
  @Roles('admin', 'lecturer', 'student')
  async getSemesterById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SemesterResponseDto> {
    return this.semestersService.getSemesterById(id);
  }

  // ── PATCH /semesters/:id ─────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Update semester details',
    description:
      'Partial update of semester fields. Date range invariant (end > start) is re-validated. ' +
      'Use PATCH /semesters/:id/status to activate/deactivate.',
  })
  @ApiParam({ name: 'id', description: 'Semester UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Updated semester',
    type: SemesterResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Date range violation' })
  @ApiResponse({ status: 404, description: 'Semester not found' })
  @Patch(':id')
  async updateSemester(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSemesterDto,
    @Req() req: Request,
  ): Promise<SemesterResponseDto> {
    return this.semestersService.updateSemester(id, dto, req.user!.sub);
  }

  // ── PATCH /semesters/:id/status ──────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Activate or deactivate a semester',
    description:
      'Setting isActive=true atomically deactivates all other active semesters in the same ' +
      'transaction, enforcing the single-active-semester invariant.',
  })
  @ApiParam({ name: 'id', description: 'Semester UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Semester status updated',
    type: SemesterResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Semester not found' })
  @Patch(':id/status')
  async updateSemesterStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSemesterStatusDto,
    @Req() req: Request,
  ): Promise<SemesterResponseDto> {
    return this.semestersService.updateSemesterStatus(id, dto, req.user!.sub);
  }

  // ── DELETE /semesters/:id ────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Delete a semester',
    description:
      'Hard-deletes a semester. Returns 409 Conflict if referenced by class_section. ' +
      'Deactivate (isActive=false) instead to preserve historical data.',
  })
  @ApiParam({ name: 'id', description: 'Semester UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Semester deleted',
    type: DeleteSemesterResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Semester has active class sections',
  })
  @Delete(':id')
  async deleteSemester(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeleteSemesterResponseDto> {
    return this.semestersService.deleteSemester(id, req.user!.sub);
  }
}
