import { apiMessage, LocalizedBadRequestException } from '../errors/api-message';
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { I18nContext } from 'nestjs-i18n';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const i18n = I18nContext.current();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = i18n
      ? i18n.t('messages.Common.error')
      : 'Máy chủ gặp sự cố. Vui lòng thử lại sau.';
    let code = 'SERVER_ERROR';
    let details: any = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = i18n
          ? i18n.t(`messages.auth.${exceptionResponse}`, {
              defaultValue: exceptionResponse as any,
            })
          : exceptionResponse;
        code = this.mapStatusToErrorCode(status);
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resObj = exceptionResponse as any;
        const rawMessage = resObj.message || message;
        message = i18n
          ? i18n.t(`messages.auth.${rawMessage}`, {
              defaultValue: rawMessage,
            })
          : rawMessage;
        code =
          resObj.code || resObj.errorCode || this.mapStatusToErrorCode(status);
        details =
          resObj.details || (resObj.message !== message ? resObj : undefined);
      }
    } else if (
      exception?.type === 'entity.too.large' ||
      exception?.status === 413 ||
      exception?.name === 'PayloadTooLargeError'
    ) {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      code = 'PAYLOAD_TOO_LARGE';
      message = apiMessage('UPLOAD_TOO_LARGE');
    } else {
      console.error('Unhandled server exception:', exception);
    }

    if (code === 'VALIDATION_ERROR' && !(exception instanceof LocalizedBadRequestException)) {
      message = i18n
        ? i18n.t('messages.validation.INVALID_DATA', {
            defaultValue: 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.' as any,
          })
        : message;
    }

    response.status(status).json({
      statusCode: status,
      error: {
        code,
        message: Array.isArray(message) ? message[0] : message,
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
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return 'PAYLOAD_TOO_LARGE';
      default:
        if (status >= 500) return 'SERVER_ERROR';
        return 'UNKNOWN';
    }
  }
}
