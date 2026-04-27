// CLI 전용 DataSource — NestJS 컨텍스트 밖에서 실행됨. process.env 직접 참조 허용
import { DataSource } from 'typeorm';
import { User } from './users/entities/user.entity';
import * as dotenv from 'dotenv';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env['DB_HOST'] ?? 'localhost',
  port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
  username: process.env['DB_USERNAME'] ?? 'postgres',
  password: process.env['DB_PASSWORD'] ?? 'postgres',
  database: process.env['DB_DATABASE'] ?? 'quality_lab',
  entities: [User],
  migrations: ['migrations/*{.ts,.js}'],
  synchronize: false,
});
