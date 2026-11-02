/**
 * current-user-response.dto.ts
 *
 * Response shape for GET /auth/me.
 * Never exposes password, hashed tokens, or internal UUIDs beyond userId.
 */
export class CurrentUserResponseDto {
  readonly userId: string;
  readonly username: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: string;
  readonly avatarUrl: string | null;
  readonly isActive: boolean;
  readonly createdAt: Date | null;
  readonly isTwoFactorEnabled: boolean;
  readonly hasRegisteredFace?: boolean;
  readonly hasFaceRegistered?: boolean;
}
