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
import { AdminResetPasswordDto } from '../dto/admin-reset-password.dto';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UpdateUserStatusDto } from '../dto/update-user-status.dto';
import { UserQueryDto } from '../dto/user-query.dto';
import {
  DeleteUserResponseDto,
  PaginatedUserResponseDto,
  ResetPasswordResponseDto,
  UpdateStatusResponseDto,
  UserDetailResponseDto,
  UserResponseDto,
} from '../dto/user-response.dto';
import { UsersService } from '../services/users.service';

/**
 * UsersController — Admin User Management (CRUD).
 *
 * All endpoints require @Roles('admin').
 *
 * Authorization (Rule R4 — Admin Full Access):
 *   Admin has unrestricted global authority over all users. No section or
 *   ownership constraints apply to any endpoint in this controller.
 */
@ApiBearerAuth('bearer')
@ApiTags('Admin — User Management')
@Controller('users')
@Roles('admin')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ── POST /users ─────────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Create a new user account',
    description:
      'Creates a User, and atomically creates StudentProfile (for student role) or LecturerProfile (for lecturer role) in the same transaction. ' +
      'Biometric face registration (Task 9) requires the StudentProfile row — it is created here. ' +
      'If no password is provided, a 12-character temporary password is auto-generated and returned in temporaryPassword.',
  })
  @ApiResponse({
    status: 201,
    description: 'User created successfully',
    type: UserResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 409, description: 'Username or email already exists' })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createUser(
    @Body() dto: CreateUserDto,
    @Req() req: Request,
  ): Promise<UserResponseDto> {
    return this.usersService.createUser(dto, req.user!.sub);
  }

  // ── GET /users ──────────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] List users (paginated, filtered, sorted)',
    description:
      'Returns a paginated list of users. Supports filtering by role and isActive status, ' +
      'full-text search across username/email/fullName, and sorting.',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated user list',
    type: PaginatedUserResponseDto,
  })
  @Get()
  async listUsers(
    @Query() query: UserQueryDto,
  ): Promise<PaginatedUserResponseDto> {
    return this.usersService.listUsers(query);
  }

  // ── GET /users/:id ──────────────────────────────────────────────────────────

  @ApiOperation({ summary: '[Admin] Get user details by ID' })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'User detail',
    type: UserDetailResponseDto,
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  @Get(':id')
  async getUserById(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserDetailResponseDto> {
    return this.usersService.getUserById(id);
  }

  // ── PATCH /users/:id ────────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Update user details',
    description:
      'Partial update of email, fullName, avatarUrl, and department. ' +
      'Username and roleName changes are not permitted via this endpoint. ' +
      'No ownership checks apply (Rule R4 — Admin Full Access).',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Updated user',
    type: UserResponseDto,
  })
  @ApiResponse({ status: 409, description: 'Email already in use' })
  @Patch(':id')
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: Request,
  ): Promise<UserResponseDto> {
    return this.usersService.updateUser(id, dto, req.user!.sub);
  }

  // ── PATCH /users/:id/status ──────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Deactivate or reactivate a user account',
    description:
      "Setting isActive=false immediately purges the user's Redis refresh-token fingerprint, " +
      'terminating any active session. The preferred mechanism for disabling users while preserving academic history.',
  })
  @ApiParam({ name: 'id', description: 'User UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Status updated',
    type: UpdateStatusResponseDto,
  })
  @Patch(':id/status')
  async updateUserStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @Req() req: Request,
  ): Promise<UpdateStatusResponseDto> {
    return this.usersService.updateUserStatus(id, dto, req.user!.sub);
  }

  // ── POST /users/:id/reset-password ──────────────────────────────────────────

  @ApiOperation({
    summary: "[Admin] Reset any user's password",
    description:
      'Resets the password for any user (student, lecturer, or admin). ' +
      'If newPassword is omitted, the server auto-generates a temporary password returned in temporaryPassword. ' +
      'If provided, the password is hashed and stored without being echoed back. ' +
      "mustChangePassword is always set to true and the target user's Redis session is immediately invalidated.",
  })
  @ApiParam({ name: 'id', description: 'Target user UUID', type: String })
  @ApiResponse({
    status: 200,
    description: 'Password reset',
    type: ResetPasswordResponseDto,
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminResetPasswordDto,
    @Req() req: Request,
  ): Promise<ResetPasswordResponseDto> {
    return this.usersService.adminResetPassword(id, dto, req.user!.sub);
  }

  // ── DELETE /users/:id ───────────────────────────────────────────────────────

  @ApiOperation({
    summary: '[Admin] Permanently delete a user account',
    description:
      'Hard-deletes a user. Performs application-level pre-checks before issuing the DB DELETE: ' +
      'lecturers with active class sections and students with enrollment/attendance records are rejected with 409 ' +
      'to prevent CASCADE data loss. Deactivate the account instead for users with academic history.',
  })
  @ApiParam({ name: 'id', description: 'User UUID to delete', type: String })
  @ApiResponse({
    status: 200,
    description: 'User deleted',
    type: DeleteUserResponseDto,
  })
  @ApiResponse({ status: 409, description: 'User has active academic history' })
  @Delete(':id')
  async deleteUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ): Promise<DeleteUserResponseDto> {
    return this.usersService.deleteUser(id, req.user!.sub);
  }
}
