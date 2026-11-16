import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Validate,
} from 'class-validator';
import { isValidIpOrCidr } from '../cidr.utils';
import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

/**
 * Custom class-validator constraint to validate IP or CIDR notation.
 */
@ValidatorConstraint({ name: 'isIpOrCidr', async: false })
export class IsIpOrCidrConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, _args: ValidationArguments): boolean {
    if (typeof value !== 'string') return false;
    return isValidIpOrCidr(value);
  }

  defaultMessage(_args: ValidationArguments): string {
    return 'ipAddress must be a valid IP address or CIDR notation (e.g. "192.168.1.1" or "172.16.0.0/12")';
  }
}

/**
 * Backward compatibility alias for IsIpOrCidrConstraint.
 */
export const IsCidrConstraint = IsIpOrCidrConstraint;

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
    description:
      'CIDR notation or bare IP (e.g. "172.16.0.0/12" or "192.168.1.1"). Bare IPs default to /32 (IPv4) or /128 (IPv6).',
  })
  @IsString()
  @Validate(IsIpOrCidrConstraint)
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
