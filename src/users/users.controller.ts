import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CreateUserWithProfileDto } from './dto/create-user-with-profile.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UserWithProfileResponseDto } from './dto/user-with-profile-response.dto';
import { UsersService } from './users.service';

/**
 * 규칙 B5: 모든 @Body() / @Param()에 DTO + Pipe 필수.
 * 규칙 B1: 반환 타입을 UserResponseDto로 명시 — Entity 직접 노출 금지.
 * 규칙 03: 현재 실험용이므로 모든 핸들러에 @Public() 명시.
 *          인증 구현 후에는 인증이 필요한 핸들러에서 @Public() 제거.
 * 실험 05: @ApiTags, @ApiBearerAuth, @ApiOperation, @ApiResponse 데코레이터 추가.
 */
@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Public()
  @ApiOperation({ summary: '사용자 생성' })
  @ApiCreatedResponse({ type: UserResponseDto, description: '생성된 사용자 정보' })
  @ApiBadRequestResponse({ description: '유효하지 않은 입력 (이메일 형식, 비밀번호 8자 미만 등)' })
  @ApiConflictResponse({ description: '이미 존재하는 이메일' })
  createUser(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
    return this.usersService.createUser(dto);
  }

  /**
   * 실험 07: 사용자 + 프로필을 단일 트랜잭션으로 생성.
   * 라우트 순서 주의: `:id` 패턴보다 앞에 위치해야 NestJS가 'with-profile'을 UUID로 오해하지 않는다.
   */
  @Post('with-profile')
  @Public()
  @ApiOperation({ summary: '사용자 + 프로필 동시 생성 (트랜잭션)' })
  @ApiCreatedResponse({ type: UserWithProfileResponseDto, description: '생성된 사용자 + 프로필 정보' })
  @ApiBadRequestResponse({ description: '유효하지 않은 입력' })
  @ApiConflictResponse({ description: '이미 존재하는 이메일' })
  createUserWithProfile(
    @Body() dto: CreateUserWithProfileDto,
  ): Promise<UserWithProfileResponseDto> {
    return this.usersService.createUserWithProfile(dto);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: '사용자 조회' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid', description: '사용자 UUID' })
  @ApiOkResponse({ type: UserResponseDto, description: '조회된 사용자 정보' })
  @ApiNotFoundResponse({ description: '사용자 없음' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserResponseDto> {
    return this.usersService.findOne(id);
  }
}
