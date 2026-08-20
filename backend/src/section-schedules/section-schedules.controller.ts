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
import { SectionSchedulesService } from './section-schedules.service';
import { CreateSectionScheduleDto } from './dto/create-section-schedule.dto';
import { UpdateSectionScheduleDto } from './dto/update-section-schedule.dto';
import {
  DeleteSectionScheduleResponseDto,
  SectionScheduleResponseDto,
} from './dto/section-schedule-response.dto';

/**
 * SectionSchedulesController — CRUD for section_schedule.
 *
 * Note: GET /class-sections/:sectionId/schedules lives in ClassSectionsController
 * to follow REST nesting. This controller handles the flat schedule resource.
 *
 * Role access:
 *   POST   /section-schedules/:id  → Admin, Lecturer
 *   PATCH  /section-schedules/:id  → Admin, Lecturer
 *   DELETE /section-schedules/:id  → Admin, Lecturer
 *
 * lecturerId is NEVER read from request body — always resolved server-side from section.
 */
@ApiBearerAuth('bearer')
@ApiTags('Section Schedules')
@Controller('section-schedules')
export class SectionSchedulesController {
  constructor(
    private readonly sectionSchedulesService: SectionSchedulesService,
  ) {}

  // ── POST /section-schedules ────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] Add a new schedule to a class section',
    description:
      'Creates a schedule slot (day, time window, room, date range) for a class section. ' +
      'Performs comprehensive multi-conflict detection: room conflict, lecturer conflict, ' +
      'and section-internal conflict are all checked and reported simultaneously. ' +
      'Adjacent classes (e.g. 09:00–10:00 and 10:00–11:00) are allowed.',
  })
  @ApiResponse({
    status: 201,
    description: 'Schedule created',
    type: SectionScheduleResponseDto,
  })
  @ApiResponse({
    status: 400,
    description:
      'Validation error (invalid time, room inactive, out of semester bounds)',
  })
  @ApiResponse({
    status: 403,
    description: 'Access denied (lecturer does not own this section)',
  })
  @ApiResponse({ status: 404, description: 'Section or room not found' })
  @ApiResponse({
    status: 409,
    description: 'One or more schedule conflicts detected (aggregated)',
  })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles('admin', 'lecturer')
  async createSchedule(
    @Body() dto: CreateSectionScheduleDto,
    @Req() req: Request,
  ): Promise<SectionScheduleResponseDto> {
    return this.sectionSchedulesService.createSchedule(
      dto,
      req.user!.sub,
      req.user!.role,
    );
  }

  // ── PATCH /section-schedules/:id ──────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] Update a schedule slot',
    description:
      'Partial update of a schedule slot. Ownership is verified in the service. ' +
      'Overlap detection runs on effective merged values. ' +
      'sectionId cannot be changed.',
  })
  @ApiParam({ name: 'id', description: 'Schedule UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Updated schedule',
    type: SectionScheduleResponseDto,
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({ status: 404, description: 'Schedule or room not found' })
  @ApiResponse({
    status: 409,
    description: 'Schedule conflict detected (aggregated)',
  })
  @Patch(':id')
  @Roles('admin', 'lecturer')
  async updateSchedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSectionScheduleDto,
    @Req() req: Request,
  ): Promise<SectionScheduleResponseDto> {
    return this.sectionSchedulesService.updateSchedule(
      id,
      dto,
      req.user!.sub,
      req.user!.role,
    );
  }


  // ── POST /section-schedules/:id/generate-sessions ───────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] Generate class sessions for a schedule',
    description:
      'Calculates and bulk-inserts all class sessions for this schedule based on the semester dates. ' +
      'Throws 409 if sessions have already been generated.',
  })
  @ApiParam({ name: 'id', description: 'Schedule UUID', type: String })
  @ApiResponse({
    status: 201,
    description: 'Sessions successfully generated',
  })
  @ApiResponse({
    status: 409,
    description: 'Sessions already generated',
  })
  @Post(':id/generate-sessions')
  @Roles('admin', 'lecturer')
  async generateSessions(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<{ generatedCount: number }> {
    return this.sectionSchedulesService.generateSessions(
      id,
      req.user!.sub,
      req.user!.role as 'admin' | 'lecturer',
    );
  }

  // ── DELETE /section-schedules/:id ─────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin|Lecturer] Delete a schedule slot',
    description:
      'Hard-deletes a schedule. Returns 409 if class_session rows have already been generated. ' +
      'Ownership is verified in the service.',
  })
  @ApiParam({ name: 'id', description: 'Schedule UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Schedule deleted',
    type: DeleteSectionScheduleResponseDto,
  })
  @ApiResponse({ status: 403, description: 'Access denied' })
  @ApiResponse({
    status: 409,
    description: 'Schedule has generated class sessions and cannot be deleted',
  })
  @Delete(':id')
  @Roles('admin', 'lecturer')
  async deleteSchedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeleteSectionScheduleResponseDto> {
    return this.sectionSchedulesService.deleteSchedule(
      id,
      req.user!.sub,
      req.user!.role,
    );
  }
}
