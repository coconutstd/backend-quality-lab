import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/**
 * 규칙 B1 / 01-type-safety:
 * Entity(User)를 직접 응답에 노출하지 않는다.
 * passwordHash 같은 민감 필드는 이 DTO에 존재하지 않으므로 유출 불가.
 */
export class UserResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000', description: '사용자 ID (UUID v4)' })
  @Expose()
  id!: string;

  @ApiProperty({ example: 'user@example.com', description: '이메일 주소' })
  @Expose()
  email!: string;

  @ApiProperty({ example: '홍길동', description: '이름' })
  @Expose()
  name!: string;
}
