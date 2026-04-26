import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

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
