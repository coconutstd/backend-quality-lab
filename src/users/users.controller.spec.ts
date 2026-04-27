import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PinoLogger } from 'nestjs-pino';
import * as request from 'supertest';
import { Server } from 'http';
import { createUserDto } from '../../test/factories/user.factory';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import {
  UserAlreadyExistsError,
  UserNotFoundError,
} from '../common/exceptions/domain.exceptions';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/** 컨트롤러 단위 테스트용 PinoLogger 최소 stub */
const noopLogger = {
  error: jest.fn(),
  warn: jest.fn(),
  info: jest.fn(),
  debug: jest.fn(),
  trace: jest.fn(),
} as unknown as PinoLogger;

describe('UsersController (unit)', () => {
  let app: INestApplication;
  let mockService: jest.Mocked<
    Pick<UsersService, 'createUser' | 'findOne'>
  >;

  beforeEach(async () => {
    mockService = {
      createUser: jest.fn(),
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: mockService },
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
    /** 실험 08: AllExceptionsFilter는 PinoLogger를 주입받으므로 stub으로 인스턴스화 */
    app.useGlobalFilters(new AllExceptionsFilter(noopLogger, false));

    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.clearAllMocks();
  });

  describe('POST /users', () => {
    it('유효한 body → 201 + UserResponseDto 형식 반환', async () => {
      // Given
      const dto = createUserDto();
      const expectedResponse: UserResponseDto = {
        id: 'uuid-controller-test',
        email: dto.email,
        name: dto.name,
      };
      mockService.createUser.mockResolvedValue(expectedResponse);

      // When
      const res = await request(app.getHttpServer() as Server)
        .post('/users')
        .send(dto)
        .expect(201);

      // Then
      expect(res.body).toMatchObject({
        id: expectedResponse.id,
        email: expectedResponse.email,
        name: expectedResponse.name,
      });
      expect(res.body).not.toHaveProperty('passwordHash');
      expect(res.body).not.toHaveProperty('password');
    });

    it('email 누락된 body → 400', async () => {
      // Given
      const invalidBody = { password: 'password123', name: '이름' };

      // When / Then
      await request(app.getHttpServer() as Server)
        .post('/users')
        .send(invalidBody)
        .expect(400);
    });

    it('name 누락된 body → 400', async () => {
      // Given
      const invalidBody = { email: 'test@example.com', password: 'password123' };

      // When / Then
      await request(app.getHttpServer() as Server)
        .post('/users')
        .send(invalidBody)
        .expect(400);
    });

    it('유효하지 않은 email 형식 → 400', async () => {
      // Given
      const invalidBody = { email: 'not-an-email', password: 'password123', name: '이름' };

      // When / Then
      await request(app.getHttpServer() as Server)
        .post('/users')
        .send(invalidBody)
        .expect(400);
    });

    it('중복 이메일 → 409 + USER_ALREADY_EXISTS error code', async () => {
      // Given
      const dto = createUserDto();
      mockService.createUser.mockRejectedValue(new UserAlreadyExistsError());

      // When
      const res = await request(app.getHttpServer() as Server)
        .post('/users')
        .send(dto)
        .expect(409);

      // Then
      expect(res.body).toMatchObject({ error: 'USER_ALREADY_EXISTS' });
    });
  });

  describe('GET /users/:id', () => {
    it('유효한 UUID → 200 + UserResponseDto', async () => {
      // Given
      const validId = '12345678-1234-1234-1234-123456789012';
      const expectedResponse: UserResponseDto = {
        id: validId,
        email: 'found@example.com',
        name: '찾기',
      };
      mockService.findOne.mockResolvedValue(expectedResponse);

      // When
      const res = await request(app.getHttpServer() as Server)
        .get(`/users/${validId}`)
        .expect(200);

      // Then
      expect(res.body).toMatchObject({
        id: validId,
        email: expectedResponse.email,
        name: expectedResponse.name,
      });
    });

    it('유효하지 않은 UUID 형식 → 400', async () => {
      // Given / When / Then
      await request(app.getHttpServer() as Server)
        .get('/users/not-a-uuid')
        .expect(400);
    });

    it('없는 ID → 404 + USER_NOT_FOUND error code', async () => {
      // Given
      const nonExistentId = '00000000-0000-0000-0000-000000000000';
      mockService.findOne.mockRejectedValue(
        new UserNotFoundError(nonExistentId),
      );

      // When
      const res = await request(app.getHttpServer() as Server)
        .get(`/users/${nonExistentId}`)
        .expect(404);

      // Then
      expect(res.body).toMatchObject({ error: 'USER_NOT_FOUND' });
    });
  });
});
