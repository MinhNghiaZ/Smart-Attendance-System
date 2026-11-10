import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  PayloadTooLargeException,
  RequestTimeoutException,
  UnauthorizedException,
} from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;
  let mockHost: ArgumentsHost;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({
          status: mockStatus,
        }),
      }),
    } as unknown as ArgumentsHost;
    jest.restoreAllMocks();
  });

  it('should map standard HTTP statuses to standardized ErrorCodes without i18n context', () => {
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined);

    const cases: Array<{
      exception: HttpException;
      expectedStatus: number;
      expectedCode: string;
    }> = [
      {
        exception: new BadRequestException('Bad input'),
        expectedStatus: HttpStatus.BAD_REQUEST,
        expectedCode: 'VALIDATION_ERROR',
      },
      {
        exception: new UnauthorizedException('No token'),
        expectedStatus: HttpStatus.UNAUTHORIZED,
        expectedCode: 'UNAUTHORIZED',
      },
      {
        exception: new ForbiddenException('Denied'),
        expectedStatus: HttpStatus.FORBIDDEN,
        expectedCode: 'FORBIDDEN',
      },
      {
        exception: new NotFoundException('Missing'),
        expectedStatus: HttpStatus.NOT_FOUND,
        expectedCode: 'NOT_FOUND',
      },
      {
        exception: new RequestTimeoutException('Timed out'),
        expectedStatus: HttpStatus.REQUEST_TIMEOUT,
        expectedCode: 'TIMEOUT',
      },
      {
        exception: new ConflictException('Duplicate check-in'),
        expectedStatus: HttpStatus.CONFLICT,
        expectedCode: 'ALREADY_CHECKED_IN',
      },
      {
        exception: new PayloadTooLargeException('File > 5MB'),
        expectedStatus: HttpStatus.PAYLOAD_TOO_LARGE,
        expectedCode: 'PAYLOAD_TOO_LARGE',
      },
      {
        exception: new HttpException(
          'Unprocessable',
          HttpStatus.UNPROCESSABLE_ENTITY,
        ),
        expectedStatus: HttpStatus.UNPROCESSABLE_ENTITY,
        expectedCode: 'UNKNOWN',
      },
      {
        exception: new HttpException('Gateway down', HttpStatus.BAD_GATEWAY),
        expectedStatus: HttpStatus.BAD_GATEWAY,
        expectedCode: 'SERVER_ERROR',
      },
    ];

    for (const c of cases) {
      mockStatus.mockClear();
      mockJson.mockClear();
      filter.catch(c.exception, mockHost);

      expect(mockStatus).toHaveBeenCalledWith(c.expectedStatus);
      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: c.expectedStatus,
          error: expect.objectContaining({
            code: c.expectedCode,
          }),
          timestamp: expect.any(String),
        }),
      );
    }
  });

  it('should preserve custom errorCode or code and details from HttpException object response', () => {
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined);

    const ex = new HttpException(
      {
        errorCode: 'LIVENESS_FAILED',
        message: ['Spoof detected', 'Second message'],
        details: { score: 0.12 },
      },
      HttpStatus.FORBIDDEN,
    );

    filter.catch(ex, mockHost);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.FORBIDDEN,
        error: {
          code: 'LIVENESS_FAILED',
          message: 'Spoof detected',
          details: { score: 0.12 },
        },
      }),
    );
  });

  it('should handle string exceptionResponse and translate via i18n when available', () => {
    const mockT = jest.fn((key: string, opts?: any) => {
      if (key === 'messages.auth.INVALID_CREDENTIALS') {
        return 'Sai tên đăng nhập hoặc mật khẩu';
      }
      if (key === 'messages.validation.INVALID_DATA') {
        return 'Dữ liệu đầu vào không hợp lệ (i18n)';
      }
      return opts?.defaultValue ?? 'Default error';
    });
    jest.spyOn(I18nContext, 'current').mockReturnValue({ t: mockT } as any);

    const stringEx = new HttpException(
      'INVALID_CREDENTIALS',
      HttpStatus.UNAUTHORIZED,
    );
    filter.catch(stringEx, mockHost);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          message: 'Sai tên đăng nhập hoặc mật khẩu',
        }),
      }),
    );

    // Also test VALIDATION_ERROR override with i18n
    const valEx = new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Raw validation error',
      details: { fieldErrors: [{ field: 'username', message: 'Required' }] },
    });
    filter.catch(valEx, mockHost);

    expect(mockJson).toHaveBeenLastCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.BAD_REQUEST,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dữ liệu đầu vào không hợp lệ (i18n)',
          details: {
            fieldErrors: [{ field: 'username', message: 'Required' }],
          },
        },
      }),
    );
  });

  it('should handle body-parser entity.too.large / PayloadTooLargeError (413)', () => {
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined);

    filter.catch({ type: 'entity.too.large', status: 413 }, mockHost);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.PAYLOAD_TOO_LARGE);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
        error: expect.objectContaining({
          code: 'PAYLOAD_TOO_LARGE',
        }),
      }),
    );
  });

  it('should handle unexpected non-HttpException errors with 500 SERVER_ERROR', () => {
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined);
    const consoleSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    filter.catch(new Error('Database connection lost'), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        error: expect.objectContaining({
          code: 'SERVER_ERROR',
          message: 'Máy chủ gặp sự cố. Vui lòng thử lại sau.',
        }),
      }),
    );
    expect(consoleSpy).toHaveBeenCalled();
  });
});
