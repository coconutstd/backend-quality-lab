# Rule 03: Security (Backend)

## 목적
SQL Injection · 시크릿 유출 · 인증/인가 누락 · 민감 로그 노출을 제거한다.
정적 패턴으로 잡히는 것은 **Hard 차단 (hook)**, 나머지는 Soft 가이드.

## 규칙 체크리스트

### SQL Injection
- [ ] Raw SQL 문자열 연결 금지 (`` `SELECT ... WHERE id = '${id}'` ``)
- [ ] Query Builder 의 `where(...)` 두 번째 인자로 파라미터 바인딩 (`.where('id = :id', { id })`)
- [ ] Repository 메서드 (`findOneBy`, `findBy`) 우선 — 기본적으로 파라미터화
- [ ] ORDER BY / LIMIT 동적 컬럼은 화이트리스트로만 허용

### 시크릿 관리
- [ ] `process.env.X` 를 여기저기서 직접 읽기 금지 — `ConfigModule` / `ConfigService` 경유
- [ ] `.env*` 는 `.gitignore`. `.env.example` 만 커밋
- [ ] 시크릿을 로그·에러 메시지·응답에 포함 금지
- [ ] DB/외부 API 패스워드는 URL 문자열에서 분리 (별도 필드)

### 인증/인가
- [ ] 모든 컨트롤러는 명시적 가드 (`@UseGuards`) 또는 `@Public()` 데코레이터 필수
- [ ] 전역 `APP_GUARD` 로 default-deny. 공개 엔드포인트는 메타데이터로 opt-in
- [ ] 리소스 소유권 체크는 서비스 레이어에서 (컨트롤러 가드는 인증만)
- [ ] JWT 는 `httpOnly` 쿠키 or `Authorization` 헤더만. 로컬스토리지 "에" 저장하라는 가이드 금지

### 로깅 · 응답 위생
- [ ] `console.log` 로 토큰 / 비밀번호 / 시크릿 / 주민번호 / 전체 이메일 출력 금지
- [ ] 에러 응답에 스택 트레이스 포함 금지 (프로덕션)
- [ ] 로그 포맷터에서 `password|token|secret|authorization` 필드 자동 마스킹

### ORM 설정
- [ ] `TypeOrmModule.synchronize: true` 는 테스트 DB 만. 프로덕션 금지 — 마이그레이션 강제
- [ ] `logging: true` 는 로컬만. 프로덕션은 쿼리 파라미터 포함 로그 금지

### HTTP
- [ ] `helmet` 기본 세팅
- [ ] CORS origin 화이트리스트 (`*` 금지)
- [ ] Rate limit (`@nestjs/throttler`) 최소 엔드포인트 단위

## 나쁜 예

```typescript
// ❌ 문자열 연결 쿼리
this.conn.query(`SELECT * FROM users WHERE email = '${email}'`)

// ❌ synchronize 프로덕션
TypeOrmModule.forRoot({ synchronize: true, ... })

// ❌ 시크릿 직접 참조
const secret = process.env.JWT_SECRET  // 여러 파일에 흩어짐

// ❌ 민감 로그
console.log('login attempt', { email, password })

// ❌ 가드 없음
@Controller('admin')
export class AdminController {
  @Get('users') findAll() { ... }  // 아무나 접근
}
```

## 좋은 예

```typescript
// ✅ 파라미터 바인딩
this.repo
  .createQueryBuilder('u')
  .where('u.email = :email', { email })
  .getOne()

// ✅ ConfigService
constructor(private readonly config: ConfigService<AppConfig, true>) {}
const secret = this.config.get('JWT_SECRET', { infer: true })

// ✅ default-deny 가드
@Module({
  providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }],
})

@Post('login')
@Public()
login(@Body() dto: LoginDto) { ... }

// ✅ 로그 위생
this.logger.log({ userId, action: 'login_success' })  // email 제외
```

## 검증 방법

```bash
# 시크릿 직접 읽기
grep -rn "process\.env\." src/ --include="*.ts" | grep -v "config\|main\.ts"

# 문자열 연결 쿼리 의심
grep -rnE "(query|raw)\(.*\\\$\{" src/ --include="*.ts"

# 민감 로그
grep -rnE "console\.log.*(token|password|secret|authorization)" src/ --include="*.ts"

# synchronize true
grep -rn "synchronize:\s*true" src/ --include="*.ts"

# Public 없이 @Controller 에 가드 누락
# → 실험 03 에서 audit 스크립트로 자동화 예정
```

## 항상 계층 (Hard 차단 예정)

| ID | 패턴 | 차단 이유 |
|---|---|---|
| B2 | `` `...${var}...` `` in `.query(` / `.raw(` | SQL Injection |
| B3 | `console.log(...)` 에 `token|password|secret` 등장 | 시크릿 누출 |
| B4 | `process.env.X` 직접 참조 | ConfigService 우회 |
| B6 | `synchronize: true` in 모듈 설정 | 프로덕션 스키마 파괴 |

실험 03 에서 `.claude/hooks/guard-always-layer.mjs` 로 구현.
