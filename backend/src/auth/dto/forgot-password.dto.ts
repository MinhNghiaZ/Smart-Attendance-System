import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({
    description: 'Email hoặc Tên đăng nhập / MSSV của tài khoản cần khôi phục',
    example: 'student1@eiu.edu.vn',
  })
  @IsString()
  @IsNotEmpty()
  identifier: string;

  @ApiProperty({
    example: 'vi',
    required: false,
    description: 'UI language locale (vi or en)',
  })
  @IsString()
  @IsOptional()
  locale?: 'vi' | 'en';
}
