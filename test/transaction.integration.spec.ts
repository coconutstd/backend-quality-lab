import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { LoggerModule, PinoLogger } from 'nestjs-pino';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { Server } from 'http';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { AddUserProfiles1714000000001 } from '../migrations/1714000000001-AddUserProfiles';
import { InitSchema1714000000000 } from '../migrations/1714000000000-InitSchema';
import { UserProfile } from '../src/users/entities/user-profile.entity';
import { User } from '../src/users/entities/user.entity';
import { UsersModule } from '../src/users/users.module';

const noopLogger = { error: jest.fn(), warn: jest.fn(), info: jest.fn() } as unknown as PinoLogger;

/**
 * 실험 07: 트랜잭션 경계 통합 테스트
 *
 * testcontainers로 실제 PostgreSQL 사용 (규칙: 인메모리 SQLite 금지).
 * 두 마이그레이션 모두 실행해 실제 스키마로 검증한다.
 *
 * 검증 항목:
 *   1. 성공 경로 — users + user_profiles 양쪽에 데이터가 존재해야 한다 (원자성)
 *   2. 중복 이메일 실패 — 롤백 후 users에도 데이터가 없어야 한다 (원자성)
 *   3. 격리 — 트랜잭션 실패 시 user_profiles에도 데이터가 없어야 한다
 */
describe('Transaction Boundaries Integration (실험 07)', () => {
  let container: StartedPostgreSqlContainer;
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('quality_lab_tx_test')
      .withUsername('test')
      .withPassword('test')
      .start();

    // 마이그레이션으로 스키마 초기화 (synchronize 금지 — 규칙 B6)
    const migrationDataSource = new DataSource({
      type: 'postgres',
      host: container.getHost(),
      port: container.getPort(),
      username: container.getUsername(),
      password: container.getPassword(),
      database: container.getDatabase(),
      entities: [User, UserProfile],
      migrations: [InitSchema1714000000000, AddUserProfiles1714000000001],
      synchronize: false,
    });
    await migrationDataSource.initialize();
    await migrationDataSource.runMigrations();
    await migrationDataSource.destroy();

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        /** 실험 08: UsersService가 PinoLogger를 주입받으므로 LoggerModule 필요 */
        LoggerModule.forRoot({ pinoHttp: { level: 'silent' } }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: container.getHost(),
          port: container.getPort(),
          username: container.getUsername(),
          password: container.getPassword(),
          database: container.getDatabase(),
          entities: [User, UserProfile],
          synchronize: false,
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
  }, 120_000);

  afterAll(async () => {
    await app.close();
    await container.stop();
  });

  beforeEach(async () => {
    // 테이블 FK 순서: user_profiles 먼저, users 다음
    await dataSource.query('TRUNCATE TABLE user_profiles, users RESTART IDENTITY CASCADE');
  });

  describe('POST /users/with-profile', () => {
    it('성공 경로 — users + user_profiles 양쪽에 데이터가 원자적으로 삽입돼야 한다', async () => {
      // Given
      const dto = {
        email: 'tx-success@example.com',
        password: 'password123',
        name: '트랜잭션유저',
        bio: 'NestJS 개발자',
        avatarUrl: 'https://example.com/avatar.png',
      };

      // When
      const res = await request(app.getHttpServer() as Server)
        .post('/users/with-profile')
        .send(dto)
        .expect(201);

      // Then — 응답 구조 확인
      expect(res.body).toMatchObject({
        email: dto.email,
        name: dto.name,
        profile: {
          bio: dto.bio,
          avatarUrl: dto.avatarUrl,
        },
      });
      expect(res.body.id).toBeDefined();
      expect(res.body.profile.id).toBeDefined();

      // DB에서 직접 확인 — users 테이블
      const userRows = await dataSource.query<{ id: string; email: string }[]>(
        'SELECT id, email FROM users WHERE id = $1',
        [res.body.id],
      );
      expect(userRows).toHaveLength(1);
      expect(userRows[0].email).toBe(dto.email);

      // DB에서 직접 확인 — user_profiles 테이블
      const profileRows = await dataSource.query<{ id: string; user_id: string; bio: string }[]>(
        'SELECT id, user_id, bio FROM user_profiles WHERE user_id = $1',
        [res.body.id],
      );
      expect(profileRows).toHaveLength(1);
      expect(profileRows[0].bio).toBe(dto.bio);
    });

    it('bio/avatarUrl 없이 생성해도 프로필은 null 값으로 존재해야 한다', async () => {
      // Given
      const dto = {
        email: 'no-profile-fields@example.com',
        password: 'password123',
        name: '프로필없는유저',
      };

      // When
      const res = await request(app.getHttpServer() as Server)
        .post('/users/with-profile')
        .send(dto)
        .expect(201);

      // Then
      expect(res.body.profile.bio).toBeNull();
      expect(res.body.profile.avatarUrl).toBeNull();

      const profileRows = await dataSource.query<{ bio: string | null }[]>(
        'SELECT bio FROM user_profiles WHERE user_id = $1',
        [res.body.id],
      );
      expect(profileRows).toHaveLength(1);
      expect(profileRows[0].bio).toBeNull();
    });

    it('중복 이메일 → 409 반환 + users 테이블에도 데이터 없어야 한다 (롤백 원자성)', async () => {
      // Given — 첫 번째 생성 성공
      const dto = {
        email: 'dup-tx@example.com',
        password: 'password123',
        name: '중복유저',
      };
      await request(app.getHttpServer() as Server)
        .post('/users/with-profile')
        .send(dto)
        .expect(201);

      const countBefore = await dataSource.query<[{ count: string }]>(
        'SELECT COUNT(*) FROM users WHERE email = $1',
        [dto.email],
      );
      expect(countBefore[0].count).toBe('1');

      // When — 같은 이메일로 재시도
      const res = await request(app.getHttpServer() as Server)
        .post('/users/with-profile')
        .send(dto)
        .expect(409);

      expect(res.body).toMatchObject({ error: 'USER_ALREADY_EXISTS' });

      // Then — 롤백 확인: users 테이블에 중복 행 없어야 함
      const countAfter = await dataSource.query<[{ count: string }]>(
        'SELECT COUNT(*) FROM users WHERE email = $1',
        [dto.email],
      );
      expect(countAfter[0].count).toBe('1'); // 여전히 1건 (새 행 없음)

      // user_profiles도 1건만 존재해야 함
      const profileCountAfter = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) FROM user_profiles
         WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
        [dto.email],
      );
      expect(profileCountAfter[0].count).toBe('1');
    });

    it('잘못된 DTO (비밀번호 8자 미만) → 400, DB에 데이터 없어야 한다', async () => {
      // Given
      const dto = {
        email: 'short-pw@example.com',
        password: 'short',
        name: '짧은비밀번호유저',
      };

      // When
      await request(app.getHttpServer() as Server)
        .post('/users/with-profile')
        .send(dto)
        .expect(400);

      // Then — ValidationPipe 에서 막혔으므로 DB에 아무것도 없어야 함
      const rows = await dataSource.query(
        'SELECT id FROM users WHERE email = $1',
        [dto.email],
      );
      expect(rows).toHaveLength(0);
    });
  });
});
