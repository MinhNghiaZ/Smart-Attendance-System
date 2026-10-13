import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { DisputesService } from './disputes.service';

@ApiBearerAuth('bearer')
@ApiTags('Disputes')
@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @ApiOperation({ summary: '[Admin|Lecturer|Student] List attendance disputes' })
  @Roles('admin', 'lecturer', 'student')
  @Get()
  async findAll(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Req() req?: Request,
  ) {
    return this.disputesService.findAll(
      { page, limit, status },
      req!.user!.sub,
      req!.user!.role as 'admin' | 'lecturer' | 'student',
    );
  }

  @ApiOperation({ summary: '[Student] Submit an attendance dispute' })
  @Roles('student')
  @Post()
  async create(
    @Body()
    body: {
      attendanceId: string;
      reason: string;
      evidenceImagePath?: string;
    },
    @Req() req: Request,
  ) {
    return this.disputesService.createDispute(body, req.user!.sub);
  }

  @ApiOperation({ summary: '[Admin|Lecturer] Resolve an attendance dispute' })
  @Roles('admin', 'lecturer')
  @Patch(':id')
  async resolve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: string; lecturerNote?: string },
    @Req() req: Request,
  ) {
    return this.disputesService.resolveDispute(
      id,
      body,
      req.user!.sub,
      req.user!.role as 'admin' | 'lecturer',
    );
  }
}
