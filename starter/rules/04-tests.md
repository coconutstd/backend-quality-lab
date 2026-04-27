# Rule 04: Tests (Backend)

## 목적
DB · 외부 API 의존성 때문에 미뤄왔던 테스트를 AI 협업 전제로 체계화한다.
**단위 / 통합 / 계약 / property-based** 4층으로 쌓고, 각 층이 서로의 사각지대를 덮는다.

## 규칙 체크리스트

### 레이어별 전략
- [ ] **서비스 단위**: 리포지토리/외부 클라이언트 mock. 비즈니스 로직만.
- [ ] **컨트롤러 단위**: 서비스 mock + `supertest` + `INestApplication`. 라우팅·DTO 검증·가드 확인.
- [ ] **통합**: `testcontainers` 로 실제 Postgres (+ Redis/MinIO 등). 인메모리 sqlite 로 대체 금지.
- [ ] **계약**: consumer-driven (Pact) — 프론트/다른 서비스 기대 스펙 고정 (실험 09)
- [ ] **Property-based**: 도메인 불변식을 `fast-check` 로 (실험 10)

### 테스트 데이터
- [ ] 테스트 팩토리 (`@faker-js/faker`) 로 무작위 + 고정 seed
- [ ] 각 테스트는 자기 데이터만 책임 — `beforeEach` 트랜잭션 롤백 또는 스키마 truncate
- [ ] 테스트 간 순서 의존 금지

### 마이그레이션 테스트
- [ ] 모든 마이그레이션은 up → 검증 → down → 재-up 회전 통과
- [ ] up 이후 기존 데이터로 새 쿼리 스모크 (실험 06)

### 커버리지 목표 (강제 아님, 참고선)
- 서비스 레이어: 80% 이상
- 컨트롤러: 주요 라우트 + 에러 분기
- 마이그레이션: 100% (up/down 각각)

## 나쁜 예

```typescript
// ❌ 인메모리 sqlite 로 Postgres 흉내 — 방언 차이로 거짓 통과
TypeOrmModule.forRoot({ type: 'sqlite', database: ':memory:' })

// ❌ 테스트 간 의존
describe('user', () => {
  let id: string
  it('creates', async () => { id = (await svc.create(...)).id })
  it('reads', async () => { expect(await svc.findOne(id)).toBeDefined() })
})

// ❌ DB 전체 mock — 통합이 아님
jest.mock('typeorm')
```

## 좋은 예

```typescript
// ✅ testcontainers 통합
let pg: StartedPostgreSqlContainer
beforeAll(async () => {
  pg = await new PostgreSqlContainer().start()
  app = await Test.createTestingModule({
    imports: [TypeOrmModule.forRoot({ type: 'postgres', url: pg.getConnectionUri(), ... })],
  }).compile()
})
afterAll(() => pg.stop())

// ✅ 서비스 단위 — 리포지토리 mock
const repo = { findOneBy: jest.fn() }
const svc = new UserService(repo as any)
repo.findOneBy.mockResolvedValueOnce(null)
await expect(svc.findOne('x')).rejects.toThrow(UserNotFoundError)

// ✅ Property-based
fc.assert(
  fc.property(fc.integer({ min: 0 }), fc.float({ min: 0, max: 1 }), (p, r) => {
    const i = calcInterest(p, r)
    return i >= 0 && i <= p
  })
)

// ✅ 마이그레이션 회전
await runner.runMigrations()       // up
await assertSchema(...)
await runner.undoLastMigration()    // down
await runner.runMigrations()        // re-up
```

## 검증 방법

```bash
# 단위
npm run test

# 통합 (testcontainers)
npm run test:e2e

# 커버리지
npm run test:cov

# in-memory sqlite 유혹 감지
grep -rn "type:\s*['\"]sqlite" src/ test/ --include="*.ts"
```
