import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { Observable, tap } from 'rxjs';

interface LogPayload {
  method: string;
  path: string;
  statusCode: number;
  duration: number;
}

/**
 * 실험 08: 요청/응답 구조화 로깅 인터셉터.
 * - 요청 완료 시 method, path, statusCode, duration 로깅.
 * - 4xx → warn, 5xx → error, 나머지 → info.
 * - 에러(예외 필터로 넘어가는 케이스) → error + err 객체 포함.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(
    @InjectPinoLogger(LoggingInterceptor.name)
    private readonly logger: PinoLogger,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      method: string;
      url: string;
    }>();
    const { method, url: path } = req;
    const start = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const res = context.switchToHttp().getResponse<{ statusCode: number }>();
          const duration = Date.now() - start;
          const statusCode = res.statusCode;
          const payload: LogPayload = { method, path, statusCode, duration };

          if (statusCode >= 500) {
            this.logger.error(payload, '요청 완료');
          } else if (statusCode >= 400) {
            this.logger.warn(payload, '요청 완료');
          } else {
            this.logger.info(payload, '요청 완료');
          }
        },
        error: (err: unknown) => {
          const duration = Date.now() - start;
          this.logger.error({ method, path, duration, err }, '요청 실패');
        },
      }),
    );
  }
}
