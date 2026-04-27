import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

/**
 * 실험 05: Swagger 스펙 추출 전용 모듈
 * TypeORM / DB 연결 없이 컨트롤러 메타데이터만으로 OpenAPI JSON 생성.
 * UsersService는 실제 호출되지 않으므로 stub으로 제공.
 */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [UsersController],
  providers: [
    {
      provide: UsersService,
      useValue: {} as UsersService, // stub — 스펙 추출용, 실제 로직 불필요
    },
  ],
})
export class SwaggerAppModule {}
