/**
 * 실험 05: OpenAPI 스펙 스냅샷 생성 스크립트
 *
 * SwaggerAppModule (TypeORM 없는 경량 모듈) 을 부트스트랩하여
 * openapi.json 을 프로젝트 루트에 저장한다.
 * DB 연결 없이 동작하므로 CI 환경에서도 실행 가능.
 *
 * 실행: npm run openapi:generate
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { SwaggerAppModule } from '../src/swagger-app.module';

async function generate(): Promise<void> {
  const app = await NestFactory.create(SwaggerAppModule, { logger: false });

  const config = new DocumentBuilder()
    .setTitle('Backend Quality Lab API')
    .setDescription('NestJS 품질 실험 API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);

  const outputPath = join(__dirname, '..', 'openapi.json');
  writeFileSync(outputPath, JSON.stringify(document, null, 2));
  console.log(`openapi.json 생성 완료 → ${outputPath}`);

  await app.close();
}

generate().catch((err: unknown) => {
  console.error('openapi.json 생성 실패:', err);
  process.exit(1);
});
