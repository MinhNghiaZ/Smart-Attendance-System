import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Public()
  @Get()
  getHello() {
    // return this.appService.getHello();
    return {
      success: true,
      message: '🚀 Xin chào! Kết nối Frontend và Backend đã thành công!',
      timestamp: new Date().toLocaleString('vi-VN'),
    };
  }
}
