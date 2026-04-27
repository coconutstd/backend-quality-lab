import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';

/**
 * 규칙 B1: Entity 직접 노출 금지 — 중첩 프로필도 DTO로 변환.
 * excludeExtraneousValues: true 와 함께 사용하므로 @Expose() 필수.
 */
class ProfileResponseDto {
  @Expose()
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @Expose()
  @ApiPropertyOptional({ example: 'NestJS 개발자' })
  bio!: string | null;

  @Expose()
  @ApiPropertyOptional({ example: 'https://example.com/avatar.png' })
  avatarUrl!: string | null;
}

export class UserWithProfileResponseDto {
  @Expose()
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @Expose()
  @ApiProperty({ example: 'user@example.com' })
  email!: string;

  @Expose()
  @ApiProperty({ example: '홍길동' })
  name!: string;

  @Expose()
  @Type(() => ProfileResponseDto)
  @ApiProperty({ type: ProfileResponseDto })
  profile!: ProfileResponseDto;
}
