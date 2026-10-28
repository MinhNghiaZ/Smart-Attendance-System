import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class Resend2faDto {
  @ApiProperty({
    description: 'Mã phiên đăng nhập tạm thời nhận được từ bước login',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsNotEmpty()
  tempToken: string;

  @ApiProperty({
    example: 'vi',
    required: false,
    description: 'UI language locale (vi or en)',
  })
  @IsString()
  @IsOptional()
  locale?: 'vi' | 'en';
}
