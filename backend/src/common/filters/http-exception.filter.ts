import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Máy chủ gặp sự cố. Vui lòng thử lại sau.';
    let code = 'SERVER_ERROR';
    let details: any = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resObj = exceptionResponse as any;
        message = resObj.message || message;
        code = resObj.code || this.mapStatusToErrorCode(status);
        details = resObj.details || (resObj.message !== message ? resObj : undefined);
      }
    } else {
      // Non-HTTP exceptions (runtime errors, db connection errors, etc.)
      console.error('Unhandled server exception:', exception);
    }

    response.status(status).json({
      statusCode: status,
      error: {
        code,
        message: Array.isArray(message) ? message[0] : message, // Format validation errors array if needed
        details,
      },
      timestamp: new Date().toISOString(),
    });
  }

  private mapStatusToErrorCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'VALIDATION_ERROR';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.REQUEST_TIMEOUT:
        return 'TIMEOUT';
      case HttpStatus.CONFLICT:
        return 'ALREADY_CHECKED_IN';
      default:
        if (status >= 500) return 'SERVER_ERROR';
        return 'UNKNOWN';
    }
  }
}
