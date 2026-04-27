import { getRepositoryToken } from '@nestjs/typeorm';
import { Test, TestingModule } from '@nestjs/testing';
import { getLoggerToken } from 'nestjs-pino';
import { DataSource, Repository } from 'typeorm';
import { createUserDto } from '../../test/factories/user.factory';
import {
  UserAlreadyExistsError,
  UserNotFoundError,
} from '../common/exceptions/domain.exceptions';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

/** TypeORM Repository<User>의 사용되는 메서드만 mock */
type MockRepository = Pick<Repository<User>, 'findOne' | 'create' | 'save'>;

function buildMockRepository(): jest.Mocked<MockRepository> {
  return {
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
  };
}

/** DataSource mock — 실험 07 트랜잭션 메서드 지원용. 단위 테스트에서는 직접 호출하지 않음. */
function buildMockDataSource(): jest.Mocked<Pick<DataSource, 'createQueryRunner'>> {
  return {
    createQueryRunner: jest.fn(),
  };
}

/** PinoLogger mock — 실험 08: DI 토큰을 통해 주입 */
const mockPinoLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

describe('UsersService', () => {
  let service: UsersService;
  let mockRepo: jest.Mocked<MockRepository>;
  let mockDataSource: jest.Mocked<Pick<DataSource, 'createQueryRunner'>>;

  beforeEach(async () => {
    mockRepo = buildMockRepository();
    mockDataSource = buildMockDataSource();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: mockRepo,
        },
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
        /**
         * 실험 08: PinoLogger는 getLoggerToken(name) 토큰으로 DI 등록된다.
         * @InjectPinoLogger(UsersService.name) 과 동일한 토큰을 mock으로 제공.
         */
        {
          provide: getLoggerToken(UsersService.name),
          useValue: mockPinoLogger,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  afterEach(() => {
    jest.clearAllMocks();
    // pinoLogger mock 상태도 초기화
    Object.values(mockPinoLogger).forEach((fn) => (fn as jest.Mock).mockClear());
  });

  describe('createUser', () => {
    it('유효한 입력으로 UserResponseDto를 반환해야 한다', async () => {
      // Given
      const dto: CreateUserDto = createUserDto({
        email: 'test@example.com',
        name: '홍길동',
      });
      const savedUser: User = {
        id: 'uuid-1234',
        email: dto.email,
        name: dto.name,
        passwordHash: `hashed_${dto.password}`,
        createdAt: new Date(),
      };

      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(savedUser);
      mockRepo.save.mockResolvedValue(savedUser);

      // When
      const result = await service.createUser(dto);

      // Then
      expect(result).toBeInstanceOf(UserResponseDto);
      expect(result.email).toBe(dto.email);
      expect(result.name).toBe(dto.name);
      expect(result.id).toBeDefined();
    });

    it('응답 DTO에 password 필드가 포함되지 않아야 한다 (규칙 B1 / Entity-Response 분리)', async () => {
      // Given
      const dto = createUserDto({ email: 'secret@example.com' });
      const savedUser: User = {
        id: 'uuid-secret',
        email: dto.email,
        name: dto.name,
        passwordHash: `hashed_${dto.password}`,
        createdAt: new Date(),
      };

      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(savedUser);
      mockRepo.save.mockResolvedValue(savedUser);

      // When
      const result = await service.createUser(dto);

      // Then
      const raw = result as unknown as Record<string, unknown>;
      expect(raw['password']).toBeUndefined();
      expect(raw['passwordHash']).toBeUndefined();
    });

    it('생성된 유저는 고유한 id를 가져야 한다', async () => {
      // Given
      const dto1 = createUserDto({ email: 'a@example.com' });
      const dto2 = createUserDto({ email: 'b@example.com' });

      const user1: User = {
        id: 'uuid-111',
        email: dto1.email,
        name: dto1.name,
        passwordHash: 'h1',
        createdAt: new Date(),
      };
      const user2: User = {
        id: 'uuid-222',
        email: dto2.email,
        name: dto2.name,
        passwordHash: 'h2',
        createdAt: new Date(),
      };

      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create
        .mockReturnValueOnce(user1)
        .mockReturnValueOnce(user2);
      mockRepo.save
        .mockResolvedValueOnce(user1)
        .mockResolvedValueOnce(user2);

      // When
      const r1 = await service.createUser(dto1);
      const r2 = await service.createUser(dto2);

      // Then
      expect(r1.id).not.toBe(r2.id);
    });

    it('동일 이메일로 두 번 생성 시 UserAlreadyExistsError를 던져야 한다', async () => {
      // Given
      const dto = createUserDto({ email: 'dup@example.com' });
      const existingUser: User = {
        id: 'uuid-existing',
        email: dto.email,
        name: dto.name,
        passwordHash: 'h',
        createdAt: new Date(),
      };

      mockRepo.findOne.mockResolvedValue(existingUser);

      // When / Then
      await expect(service.createUser(dto)).rejects.toThrow(
        UserAlreadyExistsError,
      );
    });

    it('UserAlreadyExistsError 는 ConflictException(409) 이어야 한다', async () => {
      // Given
      const dto = createUserDto({ email: 'conflict@example.com' });
      const existingUser: User = {
        id: 'uuid-conflict',
        email: dto.email,
        name: dto.name,
        passwordHash: 'h',
        createdAt: new Date(),
      };

      mockRepo.findOne.mockResolvedValue(existingUser);

      // When
      let thrown: unknown;
      try {
        await service.createUser(dto);
      } catch (e) {
        thrown = e;
      }

      // Then
      expect(thrown).toBeInstanceOf(UserAlreadyExistsError);
      expect((thrown as UserAlreadyExistsError).getStatus()).toBe(409);
    });
  });

  describe('findOne', () => {
    it('존재하는 id로 UserResponseDto를 반환해야 한다', async () => {
      // Given
      const existingUser: User = {
        id: 'uuid-found',
        email: 'find@example.com',
        name: '찾기',
        passwordHash: 'h',
        createdAt: new Date(),
      };

      mockRepo.findOne.mockResolvedValue(existingUser);

      // When
      const found = await service.findOne(existingUser.id);

      // Then
      expect(found).toBeInstanceOf(UserResponseDto);
      expect(found.id).toBe(existingUser.id);
      expect(found.email).toBe('find@example.com');
    });

    it('존재하지 않는 id로 UserNotFoundError를 던져야 한다', async () => {
      // Given
      mockRepo.findOne.mockResolvedValue(null);

      // When / Then
      await expect(
        service.findOne('00000000-0000-0000-0000-000000000000'),
      ).rejects.toThrow(UserNotFoundError);
    });

    it('UserNotFoundError 는 NotFoundException(404) 이어야 한다', async () => {
      // Given
      mockRepo.findOne.mockResolvedValue(null);

      // When
      let thrown: unknown;
      try {
        await service.findOne('00000000-0000-0000-0000-000000000000');
      } catch (e) {
        thrown = e;
      }

      // Then
      expect(thrown).toBeInstanceOf(UserNotFoundError);
      expect((thrown as UserNotFoundError).getStatus()).toBe(404);
    });

    it('findOne 응답에도 passwordHash가 노출되지 않아야 한다', async () => {
      // Given
      const existingUser: User = {
        id: 'uuid-noleak',
        email: 'noleak@example.com',
        name: '노릭',
        passwordHash: 'supersecret_hash',
        createdAt: new Date(),
      };

      mockRepo.findOne.mockResolvedValue(existingUser);

      // When
      const found = await service.findOne(existingUser.id);

      // Then
      const raw = found as unknown as Record<string, unknown>;
      expect(raw['passwordHash']).toBeUndefined();
    });
  });
});
