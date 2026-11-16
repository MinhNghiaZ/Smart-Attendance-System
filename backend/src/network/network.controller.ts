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
import { CreateNetworkDto } from './dto/create-network.dto';
import { UpdateNetworkDto } from './dto/update-network.dto';
import { NetworkQueryDto } from './dto/network-query.dto';
import {
  DeleteNetworkResponseDto,
  NetworkResponseDto,
  PaginatedNetworkResponseDto,
} from './dto/network-response.dto';
import { NetworkService } from './network.service';

/**
 * NetworkController — Admin Allowed Network Management (CRUD).
 *
 * All endpoints require @Roles('admin').
 * Every write operation invalidates the Redis CIDR cache via
 * NetworkService.invalidateCache() to ensure the attendance check-in
 * validation reflects the latest configuration immediately.
 */
@ApiBearerAuth('bearer')
@ApiTags('Admin — Network Management')
@Controller('networks')
@Roles('admin')
export class NetworkController {
  constructor(private readonly networkService: NetworkService) {}

  // ── POST /networks ───────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Add a new allowed network',
    description:
      'Creates an allowed network entry. Accepts CIDR notation or bare IP (e.g. "172.16.0.0/12" or "192.168.1.1"). ' +
      'Bare IPs default to /32 (IPv4) or /128 (IPv6). Invalidates the Redis CIDR cache on success.',
  })
  @ApiResponse({
    status: 201,
    description: 'Network created',
    type: NetworkResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Invalid IP or CIDR format' })
  @ApiResponse({ status: 409, description: 'IP/CIDR already exists' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createNetwork(
    @Body() dto: CreateNetworkDto,
    @Req() req: Request,
  ): Promise<NetworkResponseDto> {
    return this.networkService.createNetwork(dto, req.user!.sub);
  }

  // ── GET /networks ────────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] List allowed networks (paginated)',
    description:
      'Returns paginated list of allowed networks. Supports search and isActive filter.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated network list',
    type: PaginatedNetworkResponseDto,
  })
  @Get()
  async listNetworks(
    @Query() query: NetworkQueryDto,
  ): Promise<PaginatedNetworkResponseDto> {
    return this.networkService.listNetworks(query);
  }

  // ── GET /networks/:id ───────────────────────────────────────────────────────

  @ApiOperation({ summary: '[Admin] Get network details by ID' })
  @ApiParam({ name: 'id', description: 'Network UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Network detail',
    type: NetworkResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Network not found' })
  @Get(':id')
  async getNetworkById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NetworkResponseDto> {
    return this.networkService.getNetworkById(id);
  }

  // ── PATCH /networks/:id ─────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Update an allowed network',
    description:
      'Partial update of network fields. Invalidates the Redis CIDR cache on success.',
  })
  @ApiParam({ name: 'id', description: 'Network UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Updated network',
    type: NetworkResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Network not found' })
  @ApiResponse({ status: 409, description: 'IP/CIDR conflict' })
  @Patch(':id')
  async updateNetwork(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateNetworkDto,
    @Req() req: Request,
  ): Promise<NetworkResponseDto> {
    return this.networkService.updateNetwork(id, dto, req.user!.sub);
  }

  // ── DELETE /networks/:id ────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Delete an allowed network',
    description:
      'Hard-deletes a network entry. Invalidates the Redis CIDR cache on success.',
  })
  @ApiParam({ name: 'id', description: 'Network UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Network deleted',
    type: DeleteNetworkResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Network not found' })
  @Delete(':id')
  async deleteNetwork(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeleteNetworkResponseDto> {
    return this.networkService.deleteNetwork(id, req.user!.sub);
  }
}
