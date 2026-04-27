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
import { User } from '../src/users/entities/user.entity';
import { UsersModule } from '../src/users/users.module';
import { createUserDto } from './factories/user.factory';

const noopLogger = { error: jest.fn(), warn: jest.fn(), info: jest.fn() } as unknown as PinoLogger;

describe('Users Integration (testcontainers)', () => {
  let container: StartedPostgreSqlContainer;
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    // PostgreSQL 컨테이너 시작 (Docker 필요)
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('quality_lab_test')
      .withUsername('test')
      .withPassword('test')
      .start();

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
          entities: [User],
          // 테스트 전용 — 프로덕션은 마이그레이션 필수 (규칙 B6)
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
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await container.stop();
  });

  beforeEach(async () => {
    // 각 테스트 전 users 테이블 초기화 (데이터 격리)
    await dataSource.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
  });

  describe('POST /users', () => {
    it('createUser → DB에 실제 저장 확인', async () => {
      // Given
      const dto = createUserDto({ email: 'integration@example.com' });

      // When
      const res = await request(app.getHttpServer() as Server)
        .post('/users')
        .send(dto)
        .expect(201);

      // Then — DB에서 직접 조회해 저장 여부 확인
      const row = await dataSource.query<User[]>(
        'SELECT * FROM users WHERE id = $1',
        [res.body.id],
      );
      expect(row).toHaveLength(1);
      expect(row[0].email).toBe(dto.email);
      expect(row[0].name).toBe(dto.name);
    });

    it('중복 이메일 → 409 UserAlreadyExistsError', async () => {
      // Given
      const dto = createUserDto({ email: 'dup@integration.com' });
      await request(app.getHttpServer() as Server)
        .post('/users')
        .send(dto)
        .expect(201);

      // When
      const res = await request(app.getHttpServer() as Server)
        .post('/users')
        .send(dto)
        .expect(409);

      // Then
      expect(res.body).toMatchObject({ error: 'USER_ALREADY_EXISTS' });
    });

    it('passwordHash가 응답 DTO에 포함되지 않음 확인', async () => {
      // Given
      const dto = createUserDto();

      // When
      const res = await request(app.getHttpServer() as Server)
        .post('/users')
        .send(dto)
        .expect(201);

      // Then
      expect(res.body).not.toHaveProperty('passwordHash');
      expect(res.body).not.toHaveProperty('password');
    });
  });

  describe('GET /users/:id', () => {
    it('findOne → DB에서 실제 조회', async () => {
      // Given
      const dto = createUserDto({ name: '통합테스트유저' });
      const createRes = await request(app.getHttpServer() as Server)
        .post('/users')
        .send(dto)
        .expect(201);

      // When
      const res = await request(app.getHttpServer() as Server)
        .get(`/users/${createRes.body.id}`)
        .expect(200);

      // Then
      expect(res.body.id).toBe(createRes.body.id);
      expect(res.body.email).toBe(dto.email);
      expect(res.body.name).toBe(dto.name);
    });

    it('존재하지 않는 ID → 404 USER_NOT_FOUND', async () => {
      // Given
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      // When
      const res = await request(app.getHttpServer() as Server)
        .get(`/users/${nonExistentId}`)
        .expect(404);

      // Then
      expect(res.body).toMatchObject({ error: 'USER_NOT_FOUND' });
    });
  });
});
