import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuditLogsService } from './audit-logs.service';
import { AuditLogsQueryDto } from './dto/audit-logs-query.dto';
import type { PaginatedAuditLogsResponseDto } from './dto/audit-logs-response.dto';

@ApiBearerAuth('bearer')
@ApiTags('Admin — Activity & Audit Logs')
@Controller('audit-logs')
@Roles('admin')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @ApiOperation({
    summary: '[Admin] Query unified user activity and audit logs',
    description:
      'Returns paginated activity logs across Admin, Lecturer, and Student accounts. Supports strict per-user filtering via actorId.',
  })
  @Get()
  async getAuditLogs(
    @Query() query: AuditLogsQueryDto,
  ): Promise<PaginatedAuditLogsResponseDto> {
    return this.auditLogsService.getAuditLogs(query);
  }
}
