import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  /**
   * 실험 08: bufferLogs: true — 앱 초기화 중 발생하는 로그도 Pino가 수집하도록.
   * useLogger로 Pino Logger를 NestJS 기본 로거로 교체.
   */
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  /**
   * 규칙 03: helmet — HTTP 보안 헤더 (CSP, HSTS, X-Frame-Options 등)
   */
  app.use(helmet());

  /**
   * 규칙 03: CORS — * 금지, 허용 origin 화이트리스트만
   */
  app.enableCors({ origin: ['http://localhost:3000'] });

  /**
   * 규칙 B5: 전역 ValidationPipe 등록
   * - whitelist: DTO에 없는 프로퍼티 자동 제거
   * - forbidNonWhitelisted: DTO에 없는 프로퍼티가 오면 400 에러
   * - transform: @Param, @Query 를 선언 타입으로 자동 변환
   */
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  /**
   * 실험 05: Swagger / OpenAPI 문서 설정
   * - addBearerAuth(): JWT 인증 헤더를 Swagger UI에서 입력할 수 있도록 설정
   * - /api-docs  → Swagger UI
   * - /api-docs-json → OpenAPI JSON 스펙
   */
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Backend Quality Lab API')
    .setDescription('NestJS 품질 실험 API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api-docs', app, document);

  /** 규칙 B4: process.env 직접 참조 금지 → ConfigService 경유 */
  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT') ?? 3000;

  await app.listen(port);
}

bootstrap();
