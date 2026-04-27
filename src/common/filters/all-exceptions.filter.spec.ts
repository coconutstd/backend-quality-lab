import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { UserNotFoundError } from '../exceptions/domain.exceptions';

/** PinoLogger 최소 mock — 실제 로그 출력 없이 호출 여부만 검증 */
function buildMockLogger(): jest.Mocked<Pick<PinoLogger, 'error' | 'warn' | 'info'>> {
  return {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
  };
}

/** ArgumentsHost 모의 객체 생성 헬퍼 */
function buildMockHost(
  requestId = 'test-request-id',
  overrides?: Partial<{ method: string; url: string }>,
): {
  host: ArgumentsHost;
  jsonMock: jest.Mock;
  statusMock: jest.Mock;
} {
  const jsonMock = jest.fn();
  const statusMock = jest.fn().mockReturnValue({ json: jsonMock });

  const req = {
    requestId,
    method: overrides?.method ?? 'GET',
    url: overrides?.url ?? '/test',
    headers: {},
  };

  const res = {
    status: statusMock,
  };

  const host = {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ArgumentsHost;

  return { host, jsonMock, statusMock };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let mockLogger: jest.Mocked<Pick<PinoLogger, 'error' | 'warn' | 'info'>>;

  beforeEach(() => {
    mockLogger = buildMockLogger();
    // 두 번째 인수(isProduction)를 false로 고정 → 테스트 환경 격리
    filter = new AllExceptionsFilter(mockLogger as unknown as PinoLogger, false);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('HttpException 처리', () => {
    it('HttpException 입력 → 선언된 status + 올바른 포맷 응답', () => {
      // Given
      const { host, jsonMock, statusMock } = buildMockHost();
      const exception = new HttpException('Not Found', HttpStatus.NOT_FOUND);

      // When
      filter.catch(exception, host);

      // Then
      expect(statusMock).toHaveBeenCalledWith(404);
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['statusCode']).toBe(404);
      expect(body['requestId']).toBe('test-request-id');
      expect(typeof body['timestamp']).toBe('string');
      expect(typeof body['error']).toBe('string');
      expect(typeof body['message']).toBe('string');
    });

    it('도메인 예외(UserNotFoundError) → 404 + 구조화된 error/message', () => {
      // Given
      const { host, jsonMock, statusMock } = buildMockHost();
      const exception = new UserNotFoundError('uuid-123');

      // When
      filter.catch(exception, host);

      // Then
      expect(statusMock).toHaveBeenCalledWith(404);
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['statusCode']).toBe(404);
      expect(body['error']).toBe('USER_NOT_FOUND');
      expect(body['message']).toBe('사용자를 찾을 수 없습니다');
    });

    it('ValidationPipe 오류 (배열 메시지) → 400 + 첫 번째 메시지가 합쳐진 문자열', () => {
      // Given
      const { host, jsonMock, statusMock } = buildMockHost();
      const exception = new HttpException(
        { statusCode: 400, message: ['email must be a valid email', 'name should not be empty'], error: 'Bad Request' },
        HttpStatus.BAD_REQUEST,
      );

      // When
      filter.catch(exception, host);

      // Then
      expect(statusMock).toHaveBeenCalledWith(400);
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['statusCode']).toBe(400);
      expect(typeof body['message']).toBe('string');
    });
  });

  describe('알 수 없는 예외 처리', () => {
    it('Error 인스턴스 → 500 + INTERNAL_SERVER_ERROR', () => {
      // Given
      const { host, jsonMock, statusMock } = buildMockHost();
      const exception = new Error('DB connection failed');

      // When
      filter.catch(exception, host);

      // Then
      expect(statusMock).toHaveBeenCalledWith(500);
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['statusCode']).toBe(500);
      expect(body['error']).toBe('INTERNAL_SERVER_ERROR');
      expect(body['message']).toBe('서버 내부 오류가 발생했습니다');
    });

    it('string throw → 500 + INTERNAL_SERVER_ERROR', () => {
      // Given
      const { host, jsonMock, statusMock } = buildMockHost();

      // When
      filter.catch('unexpected string error', host);

      // Then
      expect(statusMock).toHaveBeenCalledWith(500);
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['statusCode']).toBe(500);
      expect(body['error']).toBe('INTERNAL_SERVER_ERROR');
    });
  });

  describe('requestId 포함 여부', () => {
    it('requestId 가 응답 body 에 포함되어야 한다', () => {
      // Given
      const requestId = 'my-trace-id-abc123';
      const { host, jsonMock } = buildMockHost(requestId);
      const exception = new HttpException('Forbidden', HttpStatus.FORBIDDEN);

      // When
      filter.catch(exception, host);

      // Then
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['requestId']).toBe(requestId);
    });

    it('requestId 가 없는 요청(미들웨어 미적용)은 "unknown" 으로 폴백해야 한다', () => {
      // Given
      const { host, jsonMock } = buildMockHost(undefined as unknown as string);
      // req.requestId 를 undefined 로 만든다
      (host.switchToHttp().getRequest() as Record<string, unknown>)['requestId'] = undefined;
      const exception = new HttpException('Error', HttpStatus.INTERNAL_SERVER_ERROR);

      // When
      filter.catch(exception, host);

      // Then
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['requestId']).toBe('unknown');
    });
  });

  describe('timestamp 포맷', () => {
    it('응답에 ISO 8601 timestamp 가 포함되어야 한다', () => {
      // Given
      const { host, jsonMock } = buildMockHost();
      const exception = new HttpException('Bad Request', HttpStatus.BAD_REQUEST);

      // When
      filter.catch(exception, host);

      // Then
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(typeof body['timestamp']).toBe('string');
      // ISO 8601 형식 검증
      expect(new Date(body['timestamp'] as string).toISOString()).toBe(body['timestamp']);
    });
  });

  describe('프로덕션 환경 stack trace 제거', () => {
    it('isProduction=true 이면 stack 필드가 응답에 없어야 한다', () => {
      // Given
      const prodFilter = new AllExceptionsFilter(mockLogger as unknown as PinoLogger, true);
      const { host, jsonMock } = buildMockHost();
      const exception = new Error('server error');

      // When
      prodFilter.catch(exception, host);

      // Then
      const body = jsonMock.mock.calls[0][0] as Record<string, unknown>;
      expect(body['stack']).toBeUndefined();
    });
  });

  describe('PinoLogger 호출 패턴 (규칙 08)', () => {
    it('4xx 예외 → logger.warn 호출', () => {
      // Given
      const { host } = buildMockHost();
      const exception = new HttpException('Not Found', HttpStatus.NOT_FOUND);

      // When
      filter.catch(exception, host);

      // Then
      expect(mockLogger.warn).toHaveBeenCalledTimes(1);
      expect(mockLogger.error).not.toHaveBeenCalled();
    });

    it('5xx 예외 → logger.error 호출', () => {
      // Given
      const { host } = buildMockHost();
      const exception = new Error('internal error');

      // When
      filter.catch(exception, host);

      // Then
      expect(mockLogger.error).toHaveBeenCalledTimes(1);
      expect(mockLogger.warn).not.toHaveBeenCalled();
    });

    it('logger.error 호출 시 requestId가 포함되어야 한다', () => {
      // Given
      const { host } = buildMockHost('trace-999');
      const exception = new Error('crash');

      // When
      filter.catch(exception, host);

      // Then
      const [logObj] = mockLogger.error.mock.calls[0] as [Record<string, unknown>, string];
      expect(logObj['requestId']).toBe('trace-999');
    });
  });
});
