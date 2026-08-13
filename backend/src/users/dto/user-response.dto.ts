/**
 * user-response.dto.ts
 *
 * Response shapes for all /users and /students endpoints.
 * Password hash and roleId are intentionally never exposed.
 * faceEmbedding vector is excluded from all responses.
 */

// ─── Single user summary ────────────────────────────────────────────────────

export class UserResponseDto {
  readonly userId: string;
  readonly username: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: string;
  readonly avatarUrl: string | null;
  readonly isActive: boolean;
  readonly mustChangePassword: boolean;
  readonly createdAt: Date | null;
  readonly hasFaceRegistered?: boolean;
  /**
   * Present ONLY when the server auto-generated the password.
   * Never echoed back when the caller supplied a password.
   */
  readonly temporaryPassword?: string;

  constructor(data: UserResponseDto) {
    Object.assign(this, data);
  }
}

// ─── Student profile metadata (nested in detail response) ──────────────────

export class StudentProfileDto {
  readonly registeredAt: Date | null;
  readonly hasFaceData: boolean;
}

// ─── Lecturer profile metadata (nested in detail response) ─────────────────

export class LecturerProfileDto {
  readonly department: string | null;
}

// ─── Full user detail with nested profile ──────────────────────────────────

export class UserDetailResponseDto {
  readonly userId: string;
  readonly username: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: string;
  readonly avatarUrl: string | null;
  readonly isActive: boolean;
  readonly mustChangePassword: boolean;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;
  readonly studentProfile?: StudentProfileDto;
  readonly lecturerProfile?: LecturerProfileDto;

  constructor(data: UserDetailResponseDto) {
    Object.assign(this, data);
  }
}

// ─── Paginated list wrapper ─────────────────────────────────────────────────

export class PaginationMetaDto {
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
}

export class PaginatedUserResponseDto {
  readonly data: UserResponseDto[];
  readonly meta: PaginationMetaDto;

  constructor(data: UserResponseDto[], meta: PaginationMetaDto) {
    this.data = data;
    this.meta = meta;
  }
}

// ─── Reset-password response ────────────────────────────────────────────────

export class ResetPasswordResponseDto {
  readonly message: string;
  readonly userId: string;
  readonly mustChangePassword: true;
  /**
   * Present ONLY when the server auto-generated the password.
   * Never echoed back when the caller supplied a password.
   */
  readonly temporaryPassword?: string;
}

// ─── Create student account response ───────────────────────────────────────

export class CreateStudentAccountResponseDto {
  readonly studentId: string;
  readonly username: string;
  readonly email: string;
  readonly fullName: string;
  readonly sectionId: string;
  /**
   * Always present — server always auto-generates the password for
   * lecturer-created student accounts.
   */
  readonly temporaryPassword: string;
  readonly mustChangePassword: true;
}

// ─── Delete response ────────────────────────────────────────────────────────

export class DeleteUserResponseDto {
  readonly message: string;
  readonly deletedUserId: string;
}

// ─── Status update response ─────────────────────────────────────────────────

export class UpdateStatusResponseDto {
  readonly message: string;
  readonly userId: string;
  readonly isActive: boolean;
}
