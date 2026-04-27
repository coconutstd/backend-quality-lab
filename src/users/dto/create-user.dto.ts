import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'user@example.com', description: '이메일 주소' })
  @IsEmail()
  email!: string;

  /** 최소 8자 — 규칙 B1: 원시 string 대신 class-validator 로 런타임 검증 */
  @ApiProperty({ example: 'password123', description: '비밀번호 (8자 이상)', minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: '홍길동', description: '이름' })
  @IsString()
  name!: string;
}
