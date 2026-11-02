import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class Toggle2faDto {
  @ApiProperty({
    description: 'Set to true to enable 2FA, false to disable',
    example: true,
  })
  @IsBoolean()
  enabled: boolean;
}
