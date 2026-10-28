import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length } from 'class-validator';

export class Verify2faDto {
  @ApiProperty({
    description: 'Mã phiên đăng nhập tạm thời nhận được từ bước login',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsNotEmpty()
  tempToken: string;

  @ApiProperty({
    description: 'Mã xác thực 6 số gửi qua email',
    example: '654321',
  })
  @IsString()
  @Length(6, 6)
  otp: string;
}
