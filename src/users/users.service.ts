import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { plainToInstance } from 'class-transformer';
import { DataSource, Repository } from 'typeorm';
import {
  UserAlreadyExistsError,
  UserNotFoundError,
} from '../common/exceptions/domain.exceptions';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateUserWithProfileDto } from './dto/create-user-with-profile.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UserWithProfileResponseDto } from './dto/user-with-profile-response.dto';
import { UserProfile } from './entities/user-profile.entity';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectPinoLogger(UsersService.name)
    private readonly logger: PinoLogger,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    /** 실험 07: 멀티 테이블 트랜잭션을 위해 DataSource 주입 */
    private readonly dataSource: DataSource,
  ) {}

  async createUser(dto: CreateUserDto): Promise<UserResponseDto> {
    const existing = await this.usersRepository.findOne({
      where: { email: dto.email },
    });

    if (existing) {
      // 규칙 B3: PII 금지 — 이메일을 예외 메시지에 직접 노출하지 않는다
      throw new UserAlreadyExistsError();
    }

    const user = this.usersRepository.create({
      email: dto.email,
      name: dto.name,
      /** 실제 운영에서는 bcrypt 등으로 해시 — 여기서는 실험용 플레이스홀더 */
      passwordHash: `hashed_${dto.password}`,
    });

    const saved = await this.usersRepository.save(user);

    /** 규칙 B3: PII 금지 — email 제외, userId만 로깅 */
    this.logger.info({ userId: saved.id }, '사용자 생성 완료');

    return plainToInstance(UserResponseDto, saved, {
      excludeExtraneousValues: true,
    });
  }

  /**
   * 실험 07: 트랜잭션 경계 — users + user_profiles 두 테이블에 동시 쓰기.
   * QueryRunner 패턴:
   *   1. connect → startTransaction
   *   2. 성공 시 commitTransaction
   *   3. 실패 시 rollbackTransaction (catch)
   *   4. finally에서 release (커넥션 풀 반환 보장)
   *
   * 규칙: 외부 API 호출은 이 트랜잭션 밖에서 수행한다 (side-effect 비가역성).
   */
  async createUserWithProfile(
    dto: CreateUserWithProfileDto,
  ): Promise<UserWithProfileResponseDto> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const user = queryRunner.manager.create(User, {
        email: dto.email,
        name: dto.name,
        passwordHash: `hashed_${dto.password}`,
      });
      const savedUser = await queryRunner.manager.save(user);

      const profile = queryRunner.manager.create(UserProfile, {
        userId: savedUser.id,
        bio: dto.bio ?? null,
        avatarUrl: dto.avatarUrl ?? null,
      });
      const savedProfile = await queryRunner.manager.save(profile);

      await queryRunner.commitTransaction();

      /** 규칙 B3: PII 금지 — email 제외, userId만 로깅 */
      this.logger.info({ userId: savedUser.id }, '사용자+프로필 생성 완료');

      return plainToInstance(
        UserWithProfileResponseDto,
        { ...savedUser, profile: savedProfile },
        { excludeExtraneousValues: true },
      );
    } catch (err) {
      await queryRunner.rollbackTransaction();
      // unique 제약 위반 → 이미 존재하는 이메일
      if (err instanceof Error && err.message.includes('unique')) {
        throw new UserAlreadyExistsError();
      }
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async findOne(id: string): Promise<UserResponseDto> {
    const user = await this.usersRepository.findOne({ where: { id } });

    if (!user) {
      this.logger.warn({ id }, '사용자 없음');
      throw new UserNotFoundError(id);
    }

    return plainToInstance(UserResponseDto, user, {
      excludeExtraneousValues: true,
    });
  }
}
