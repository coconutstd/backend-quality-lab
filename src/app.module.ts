import { IncomingMessage } from 'node:http';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { UserProfile } from './users/entities/user-profile.entity';
import { User } from './users/entities/user.entity';
import { UsersModule } from './users/users.module';

/** RequestIdMiddleware가 주입하는 requestId 필드 타입 확장 */
type IncomingMessageWithRequestId = IncomingMessage & { requestId?: string };

@Module({
  imports: [
    /** 규칙 B4: process.env 직접 참조 금지 → ConfigService 경유 */
    ConfigModule.forRoot({ isGlobal: true }),

    /**
     * 실험 08: Pino 구조화 로깅 전역 등록.
     * - forRootAsync: ConfigService 주입으로 규칙 B4 준수.
     * - redact: 민감 필드 자동 마스킹 (password, token, authorization, secret).
     * - genReqId: RequestIdMiddleware가 주입한 requestId를 pino-http가 req.id로 바인딩.
     * - customProps: 모든 로그 라인에 requestId 자동 포함.
     */
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.get<string>('NODE_ENV') === 'production' ? 'info' : 'debug',
          transport:
            config.get<string>('NODE_ENV') !== 'production'
              ? { target: 'pino-pretty', options: { colorize: true, singleLine: true } }
              : undefined,
          redact: {
            paths: [
              'req.headers.authorization',
              'req.body.password',
              'req.body.token',
              'req.body.secret',
            ],
            censor: '[REDACTED]',
          },
          /** RequestIdMiddleware가 주입한 requestId를 pino-http req.id로 연결 */
          genReqId: (req: IncomingMessageWithRequestId) =>
            req.requestId ?? randomUUID(),
          /** 모든 로그 라인에 requestId 자동 포함 */
          customProps: (req: IncomingMessageWithRequestId) => ({
            requestId: req.requestId,
          }),
        },
      }),
    }),

    /**
     * 규칙 B6: synchronize: false — 프로덕션에서는 마이그레이션만 사용.
     * 규칙 B4: 환경변수는 ConfigService 경유.
     */
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST', 'localhost'),
        port: configService.get<number>('DB_PORT', 5432),
        username: configService.get<string>('DB_USERNAME', 'postgres'),
        password: configService.get<string>('DB_PASSWORD', 'postgres'),
        database: configService.get<string>('DB_DATABASE', 'quality_lab'),
        entities: [User, UserProfile],
        synchronize: false, // 규칙 B6: 프로덕션 환경에서는 마이그레이션 필수
        migrations: ['dist/migrations/*{.ts,.js}'],
      }),
    }),

    /**
     * 규칙 03: Rate limiting — 전역 ThrottlerGuard 로 모든 엔드포인트 보호.
     * ttl: 60_000ms (1분), limit: 100 요청.
     */
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),

    UsersModule,
  ],
  providers: [
    /**
     * 실험 08: AllExceptionsFilter를 APP_FILTER 토큰으로 등록.
     * DI를 통해 PinoLogger를 주입받으므로, main.ts의 useGlobalFilters(new ...) 방식 대신 사용.
     */
    { provide: APP_FILTER, useClass: AllExceptionsFilter },

    /**
     * 규칙 03: default-deny 인증 가드 전역 등록.
     * 공개 엔드포인트는 @Public() 데코레이터로 명시적 opt-in.
     */
    { provide: APP_GUARD, useClass: JwtAuthGuard },

    /** 규칙 03: Rate limit 전역 적용 */
    { provide: APP_GUARD, useClass: ThrottlerGuard },

    /** 실험 08: 요청/응답 로깅 인터셉터 전역 등록 */
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
