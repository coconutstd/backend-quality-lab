import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, IsUrl, MinLength } from 'class-validator';

/**
 * 실험 07: 사용자 + 프로필을 단일 트랜잭션으로 생성하는 DTO.
 * 규칙 B1: DTO 모든 필드 명시적 타입 선언.
 * 규칙 B5: @Body()에 ValidationPipe와 함께 사용.
 */
export class CreateUserWithProfileDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'password123', minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: '홍길동' })
  @IsString()
  name!: string;

  @ApiPropertyOptional({ example: 'NestJS 개발자' })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiPropertyOptional({ example: 'https://example.com/avatar.png' })
  @IsOptional()
  @IsUrl()
  avatarUrl?: string;
}
