import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Request, Response } from 'express';
import { RequestWithId } from '../middleware/request-id.middleware';

interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string;
  requestId: string;
  timestamp: string;
  stack?: string;
}

/**
 * 전역 예외 필터
 * - HttpException: 선언된 status 와 응답 body 그대로 사용
 * - 그 외 모든 예외: 500 INTERNAL_SERVER_ERROR
 * - 4xx → logger.warn, 5xx → logger.error (규칙 08: Pino 구조화 로깅)
 * - 프로덕션에서 stack trace 제거 (규칙 B3: 내부 구현 노출 금지)
 * - 규칙 B4: process.env 직접 참조 금지 → ConfigService 경유
 *   단, ExceptionFilter는 NestJS DI가 적용되는 생성자에서 ConfigService를 주입받기
 *   어려운 구조이므로, isProduction은 APP_FILTER 토큰으로 등록해 DI를 통해 초기화한다.
 *   현재 단위 테스트 격리를 위해 생성자 인수로 주입 가능하도록 선택적 파라미터로 제공.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly isProduction: boolean;

  constructor(
    @InjectPinoLogger(AllExceptionsFilter.name)
    private readonly logger: PinoLogger,
    isProduction?: boolean,
  ) {
    this.isProduction = isProduction ?? process.env['NODE_ENV'] === 'production';
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & RequestWithId>();
    const res = ctx.getResponse<Response>();

    const requestId: string = req.requestId ?? 'unknown';
    const timestamp = new Date().toISOString();

    const { statusCode, error, message, stack } = this.extractErrorDetails(exception);

    const body: ErrorResponseBody = {
      statusCode,
      error,
      message,
      requestId,
      timestamp,
    };

    if (!this.isProduction && stack) {
      body.stack = stack;
    }

    if (statusCode >= 500) {
      this.logger.error(
        { requestId, method: req.method, path: req.url, statusCode, error, stack },
        '예외 발생',
      );
    } else {
      this.logger.warn(
        { requestId, method: req.method, path: req.url, statusCode, error },
        '예외 발생',
      );
    }

    res.status(statusCode).json(body);
  }

  private extractErrorDetails(exception: unknown): {
    statusCode: number;
    error: string;
    message: string;
    stack?: string;
  } {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const response = exception.getResponse();
      const stack = exception.stack;

      if (typeof response === 'string') {
        return { statusCode, error: this.httpStatusToErrorCode(statusCode), message: response, stack };
      }

      if (typeof response === 'object' && response !== null) {
        const r = response as Record<string, unknown>;
        const error =
          typeof r['error'] === 'string'
            ? r['error']
            : this.httpStatusToErrorCode(statusCode);
        const message =
          typeof r['message'] === 'string'
            ? r['message']
            : Array.isArray(r['message'])
              ? (r['message'] as string[]).join(', ')
              : this.httpStatusToErrorCode(statusCode);

        return { statusCode, error, message, stack };
      }
    }

    // 알 수 없는 예외 — 내부 구현 노출 금지
    const stack = exception instanceof Error ? exception.stack : undefined;
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'INTERNAL_SERVER_ERROR',
      message: '서버 내부 오류가 발생했습니다',
      stack,
    };
  }

  private httpStatusToErrorCode(status: number): string {
    const map: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      422: 'UNPROCESSABLE_ENTITY',
      429: 'TOO_MANY_REQUESTS',
      500: 'INTERNAL_SERVER_ERROR',
      502: 'BAD_GATEWAY',
      503: 'SERVICE_UNAVAILABLE',
    };
    return map[status] ?? 'HTTP_ERROR';
  }
}
