import { BadRequestException, ValidationPipe } from '@nestjs/common';

export class CustomValidationPipe extends ValidationPipe {
  constructor() {
    super({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: (errors) => {
        const formattedErrors = errors.map((err) => ({
          field: err.property,
          message:
            Object.values(err.constraints || {})[0] || 'Dữ liệu không hợp lệ.',
        }));
        return new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.',
          details: {
            fieldErrors: formattedErrors,
          },
        });
      },
    });
  }
}
