/**
 * 실험 09: Contract Testing — Provider 측 계약 검증
 *
 * Consumer가 생성한 pacts/frontend-app-backend-quality-lab.json 파일을 로드하여
 * 실제 NestJS 앱이 계약을 만족하는지 검증한다.
 *
 * 전제 조건:
 * - `npm run test:pact:consumer` 실행 후 pacts/*.json 이 생성되어 있어야 한다.
 * - Docker 환경에서 testcontainers Postgres 컨테이너가 실행 가능해야 한다.
 *
 * 실행: npm run test:pact:provider
 */

import * as path from 'path';
import * as http from 'http';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { LoggerModule, PinoLogger } from 'nestjs-pino';
import { Verifier } from '@pact-foundation/pact';
import { DataSource } from 'typeorm';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { User } from '../../src/users/entities/user.entity';
import { UsersModule } from '../../src/users/users.module';

const PACT_FILE = path.resolve(process.cwd(), 'pacts', 'frontend-app-backend-quality-lab.json');

const noopLogger = {
  error: jest.fn(),
  warn: jest.fn(),
  info: jest.fn(),
} as unknown as PinoLogger;

describe('Users API 계약 검증 (Provider)', () => {
  let container: StartedPostgreSqlContainer;
  let app: INestApplication;
  let dataSource: DataSource;
  let server: http.Server;
  let port: number;

  beforeAll(async () => {
    // testcontainers Postgres 시작 (Docker 필요)
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('quality_lab_pact')
      .withUsername('test')
      .withPassword('test')
      .start();

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        LoggerModule.forRoot({ pinoHttp: { level: 'silent' } }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: container.getHost(),
          port: container.getPort(),
          username: container.getUsername(),
          password: container.getPassword(),
          database: container.getDatabase(),
          entities: [User],
          // 테스트 전용 — Provider 상태 초기화를 위해 synchronize 허용 (규칙 B6 예외)
          synchronize: true,
        }),
        UsersModule,
      ],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter(noopLogger, false));
    await app.init();

    dataSource = module.get<DataSource>(DataSource);

    // 사용 가능한 포트에 서버 바인딩
    server = app.getHttpServer() as http.Server;
    await new Promise<void>((resolve) => {
      server.listen(0, () => resolve());
    });
    port = (server.address() as { port: number }).port;
  }, 120_000);

  afterAll(async () => {
    await app.close();
    await container.stop();
  });

  it('pacts/ 폴더의 계약을 모두 검증한다', async () => {
    const verifier = new Verifier({
      provider: 'backend-quality-lab',
      providerBaseUrl: `http://localhost:${port}`,
      pactUrls: [PACT_FILE],
      logLevel: 'error',

      /**
       * Provider State Handler:
       * Consumer 테스트의 .given('...') 에 대응하는 DB 초기 상태를 설정한다.
       * 각 상태 핸들러 실행 전/후 테이블을 초기화해 테스트 격리를 보장한다.
       */
      stateHandlers: {
        '사용자 abc-123이 존재한다': async () => {
          await dataSource.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
          await dataSource.query(`
            INSERT INTO users (id, email, name, password_hash)
            VALUES (
              'abc12345-0000-0000-0000-000000000001',
              'user@example.com',
              '홍길동',
              'hashed_password'
            )
          `);
        },
        '사용자 not-exist가 존재하지 않는다': async () => {
          await dataSource.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
        },
        '이메일이 중복되지 않는 상태': async () => {
          await dataSource.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
        },
      },
    });

    await verifier.verifyProvider();
  }, 60_000);
});
