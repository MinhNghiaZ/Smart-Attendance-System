import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Validate,
} from 'class-validator';
import { isValidCidr } from '../cidr.utils';
import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

/**
 * Custom class-validator constraint to validate CIDR notation.
 */
@ValidatorConstraint({ name: 'isCidr', async: false })
export class IsCidrConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, _args: ValidationArguments): boolean {
    if (typeof value !== 'string') return false;
    return isValidCidr(value);
  }

  defaultMessage(_args: ValidationArguments): string {
    return 'ipAddress must be a valid CIDR notation (e.g. "172.16.0.0/12" or "10.0.0.1/32")';
  }
}

/**
 * CreateNetworkDto — validated request body for POST /networks (Admin).
 */
export class CreateNetworkDto {
  @ApiProperty({
    example: 'Campus LAN B4',
    description: 'Human-readable name for this network entry',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  networkName!: string;

  @ApiProperty({
    example: '172.16.0.0/12',
    description: 'CIDR notation (IPv4 or IPv6). Use /32 for a single IP.',
  })
  @IsString()
  @Validate(IsCidrConstraint)
  ipAddress!: string;

  @ApiPropertyOptional({
    example: 'Internal campus wireless network covering building B4',
    description: 'Optional description',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether this network is active (default: true)',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}
