import { ExecutionContext, CallHandler } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { of, throwError } from 'rxjs';
import { LoggingInterceptor } from './logging.interceptor';

function buildMockLogger(): jest.Mocked<Pick<PinoLogger, 'info' | 'warn' | 'error'>> {
  return {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
}

function buildMockContext(
  method = 'GET',
  url = '/users',
  statusCode = 200,
): ExecutionContext {
  const request = { method, url };
  const response = { statusCode };

  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
}

function buildMockHandler(returnValue: unknown = { id: '1' }): CallHandler {
  return {
    handle: () => of(returnValue),
  };
}

function buildErrorHandler(error: Error): CallHandler {
  return {
    handle: () => throwError(() => error),
  };
}

describe('LoggingInterceptor', () => {
  let interceptor: LoggingInterceptor;
  let mockLogger: jest.Mocked<Pick<PinoLogger, 'info' | 'warn' | 'error'>>;

  beforeEach(() => {
    mockLogger = buildMockLogger();
    interceptor = new LoggingInterceptor(mockLogger as unknown as PinoLogger);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('정상 응답 로깅', () => {
    it('200 응답 → logger.info 호출 + method/path/statusCode/duration 포함', (done) => {
      // Given
      const ctx = buildMockContext('GET', '/users', 200);
      const handler = buildMockHandler();

      // When
      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          // Then
          expect(mockLogger.info).toHaveBeenCalledTimes(1);
          const [payload, msg] = mockLogger.info.mock.calls[0] as [Record<string, unknown>, string];
          expect(payload['method']).toBe('GET');
          expect(payload['path']).toBe('/users');
          expect(payload['statusCode']).toBe(200);
          expect(typeof payload['duration']).toBe('number');
          expect(msg).toBe('요청 완료');
          done();
        },
      });
    });

    it('201 응답 → logger.info 호출 (2xx는 모두 info)', (done) => {
      // Given
      const ctx = buildMockContext('POST', '/users', 201);
      const handler = buildMockHandler();

      // When
      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          // Then
          expect(mockLogger.info).toHaveBeenCalledTimes(1);
          expect(mockLogger.warn).not.toHaveBeenCalled();
          expect(mockLogger.error).not.toHaveBeenCalled();
          done();
        },
      });
    });
  });

  describe('4xx 응답 로깅', () => {
    it('404 응답 → logger.warn 호출', (done) => {
      // Given
      const ctx = buildMockContext('GET', '/users/unknown-id', 404);
      const handler = buildMockHandler();

      // When
      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          // Then
          expect(mockLogger.warn).toHaveBeenCalledTimes(1);
          expect(mockLogger.info).not.toHaveBeenCalled();
          expect(mockLogger.error).not.toHaveBeenCalled();
          const [payload] = mockLogger.warn.mock.calls[0] as [Record<string, unknown>];
          expect(payload['statusCode']).toBe(404);
          done();
        },
      });
    });

    it('400 응답 → logger.warn 호출', (done) => {
      // Given
      const ctx = buildMockContext('POST', '/users', 400);
      const handler = buildMockHandler();

      // When
      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          // Then
          expect(mockLogger.warn).toHaveBeenCalledTimes(1);
          done();
        },
      });
    });
  });

  describe('5xx 응답 로깅', () => {
    it('500 응답 → logger.error 호출', (done) => {
      // Given
      const ctx = buildMockContext('GET', '/users', 500);
      const handler = buildMockHandler();

      // When
      interceptor.intercept(ctx, handler).subscribe({
        complete: () => {
          // Then
          expect(mockLogger.error).toHaveBeenCalledTimes(1);
          expect(mockLogger.info).not.toHaveBeenCalled();
          expect(mockLogger.warn).not.toHaveBeenCalled();
          done();
        },
      });
    });
  });

  describe('에러(예외) 처리 로깅', () => {
    it('핸들러에서 에러 발생 → logger.error 호출 + err 객체 포함', (done) => {
      // Given
      const ctx = buildMockContext();
      const error = new Error('DB connection lost');
      const handler = buildErrorHandler(error);

      // When
      interceptor.intercept(ctx, handler).subscribe({
        error: () => {
          // Then
          expect(mockLogger.error).toHaveBeenCalledTimes(1);
          const [payload] = mockLogger.error.mock.calls[0] as [Record<string, unknown>];
          expect(payload['err']).toBe(error);
          expect(typeof payload['duration']).toBe('number');
          done();
        },
      });
    });
  });
});
