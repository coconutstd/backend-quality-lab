import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { DataSource } from 'typeorm';
import { User } from '../src/users/entities/user.entity';
import { InitSchema1714000000000 } from '../migrations/1714000000000-InitSchema';

describe('마이그레이션 회전 테스트', () => {
  let container: StartedPostgreSqlContainer;
  let dataSource: DataSource;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();
    dataSource = new DataSource({
      type: 'postgres',
      url: container.getConnectionUri(),
      entities: [User],
      migrations: [InitSchema1714000000000],
      // 테스트도 synchronize 금지 — 마이그레이션으로만 (규칙 B6)
      synchronize: false,
    });
    await dataSource.initialize();
  }, 60_000);

  afterAll(async () => {
    await dataSource.destroy();
    await container.stop();
  });

  it('up 마이그레이션 후 users 테이블이 존재해야 한다', async () => {
    await dataSource.runMigrations();

    const exists = await dataSource.query<[{ exists: string }]>(
      `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'users')`,
    );
    expect(exists[0].exists).toBe(true);
  });

  it('up 후 users 테이블에 데이터 삽입이 가능해야 한다', async () => {
    const result = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (id, email, name, password_hash) VALUES (uuid_generate_v4(), $1, $2, $3) RETURNING id`,
      ['test@example.com', '홍길동', 'hashed_pw'],
    );
    expect(result[0].id).toBeDefined();
  });

  it('down 마이그레이션 후 users 테이블이 삭제돼야 한다', async () => {
    await dataSource.undoLastMigration();

    const exists = await dataSource.query<[{ exists: string }]>(
      `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'users')`,
    );
    expect(exists[0].exists).toBe(false);
  });

  it('re-up 마이그레이션이 성공해야 한다 (회전 완료)', async () => {
    await dataSource.runMigrations();

    const exists = await dataSource.query<[{ exists: string }]>(
      `SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'users')`,
    );
    expect(exists[0].exists).toBe(true);
  });
});
