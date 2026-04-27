@AGENTS.md

# Backend Quality Lab

AI 가 백엔드에서 "중요하지만 귀찮아서 미뤘던 것들" 을 실제로 잘 처리해주는지,
그리고 남는 **검증 비용** 을 구조/범위/시점 전략으로 어떻게 줄이는지 측정하는 실험.

---

## 🔰 세션 시작 시 먼저 읽을 것

1. **`AI_QUALITY_BASELINE.md`** — 왜 이 랩이 존재하는지 (백엔드 버그의 비가역성·지연 발견·파급 효과)
2. **`README.md`** — 랩 전체 지도 + 계층별 자동 방어 구조
3. **`rules/ROADMAP.md`** — 15개 실험 계획 (Phase A~D)
4. **필요한 실험 번호의 `rules/0N-*.md`** — 현재 진행할 실험의 규칙 체크리스트

### 현재 상태 (Phase A~B 완료)

- NestJS 11 앱 스캐폴드 완료 (`src/`, `package.json`, `migrations/`, `test/`).
- `.claude/hooks/guard-always-layer.mjs` 이식 완료 (실험 03).
- 실험 01~10 구현 완료 — 다만 `results/0N-*.md` 기록은 일부만 존재 (00, 08, 09, 10). 01~07 결과 정리는 미완.
- 인프라: testcontainers, Pact v16, fast-check v4.7.0, nestjs-pino, Swagger.
- 자매 레포 `../ai-quality-lab/` (프론트 버전) — 실험 13~15 (Stop hook · pr:gate · starter) 이식 시 참조.

### 다음 액션 후보

- **A. 실험 11 (Risk-based Gate)** — PR 라벨(`risk:read`/`risk:write-single`/`risk:tx`/`risk:migration`) 기반 검증 강도 차등. `rules/11-risk-based-gate.md` 작성 → 라벨 자동 제안 스크립트 → 게이트 매핑 정의.
- **B. 실험 12 (Shift-Left Design Review)** — 기획서 단계 AI 리뷰 프로토콜 + `.claude/skills/design-review` 템플릿.
- **C. 결과 기록 보완** — 실험 01~07 의 `results/` 파일 backfill (Phase C 진입 전 정리).

## 스택

- **NestJS 11** + **TypeScript (strict)**
- **TypeORM** (실험 06~ 에서 결정; Prisma 비교 가능)
- **Jest** (단위/통합) + **testcontainers** (실험 04~)
- **Swagger/OpenAPI** (실험 05~)
- **fast-check** (실험 10)
- **Pact** (실험 09)

## 실험 구조

```
rules/          ← 규칙 명세 (실험별 컨텍스트로 사용)
├── 01-type-safety.md
├── 02-error-handling.md
├── 03-security.md
├── 04-tests.md
└── ROADMAP.md  ← 전체 실험 계획 (프론트랩 01~20 에 대응하는 백엔드판)

src/            ← NestJS 앱 (실험을 거치며 성장)
test/           ← 단위 + 통합 + e2e
results/        ← 실험 결과 (정량·정성 대조)
```

## 실험 흐름

1. `rules/0N-*.md` 를 컨텍스트로 제공 — "이 규칙을 적용해줘"
2. AI 가 코드 생성/수정
3. 규칙 체크리스트로 검증 (`npm run test`, `tsc --noEmit`, 보안 grep 등)
4. `results/0N-*.md` 에 결과 기록 (원래 문제 → 어떤 방식으로 해결 → 한계)

## 프론트랩과 무엇이 다른가

프론트랩은 "AI 가 하면 잘 된다" 를 증명한 뒤 자동 게이트로 내재화했다.
이 랩은 그 전제 위에 **백엔드 고유의 3가지 특성** 을 얹는다:

| 특성 | 의미 | 랩이 다루는 방식 |
|---|---|---|
| **비가역성** | 롤백해도 DB 에 남은 행은 그대로 | DB CHECK constraint · 마이그레이션 dry-run · 트랜잭션 경계 테스트 |
| **지연 발견** | 버그가 쌓이다 몇 달 뒤 터짐 | Contract test · Property-based · Shift-left 설계 리뷰 |
| **파급 효과** | MSA 에서 한 서비스 → 전체 전파 | OpenAPI drift 검출 · 계약 테스트 · 이벤트 스키마 레지스트리 |

---

## 항상 계층 (코드 작성 시 자동 적용)

아래 규칙은 **요청에 명시되지 않아도** 모든 코드 생성/수정에서 기본값이다.
실험 03 에서 `.claude/hooks/guard-always-layer.mjs` 가 Write/Edit 시점에 정적 패턴을 **기계 차단** 할 예정.

| ID | 규칙 | 출처 |
|---|---|---|
| B1 | `any` 사용 금지. 모르는 입력은 `unknown` + 타입 가드 or DTO + class-validator. | `rules/01-type-safety.md` |
| B2 | 원시 SQL 문자열 연결 금지 (`` `... ${x} ...` `` in query builder). 파라미터 바인딩 필수. | `rules/03-security.md` |
| B3 | `console.log` 로 토큰/비밀번호/시크릿/PII 출력 금지. Logger 사용. | `rules/03-security.md` |
| B4 | `process.env.X` 직접 참조 금지. `ConfigService` / `@InjectConfig` 경유. | `rules/03-security.md` |
| B5 | 컨트롤러 핸들러의 `@Body()` / `@Query()` / `@Param()` 에 DTO + ValidationPipe 없는 경우 금지. | `rules/01-type-safety.md` |
| B6 | TypeORM/Prisma 의 `synchronize: true` 프로덕션 환경 금지 — 마이그레이션 강제. | `rules/03-security.md` |

### 규칙 위반 대응
hook 이 위반을 발견해 편집을 차단하면, 차단 사유에 적힌 대안으로 재작성 후 다시 시도한다.
hook 을 우회하는 수정은 하지 않는다 — 맥락상 예외가 필요하면 사용자에게 사유를 먼저 설명.

---

## 추가 가이드 (Hard 차단 불가, Soft 유도)

### 에러 (rules/02)
- 모든 `async/await` 에 `try-catch` 또는 전역 `ExceptionFilter` 경유.
- 도메인 예외는 `HttpException` 상속으로 계층화. 표준 에러 응답 포맷 유지.
- 서비스 레이어에서 예외 메시지에 PII/secret 포함 금지.

### 트랜잭션 (rules/ROADMAP 07)
- 여러 테이블/aggregate 에 쓰는 작업은 `QueryRunner` 또는 `@Transaction`.
- 외부 API 호출을 DB 트랜잭션 안에 넣지 않는다 (side-effect 분리).
- 실패 시 보상 트랜잭션(compensation) 을 명시적으로 설계.

### 테스트 (rules/04)
- 서비스 단위: 리포지토리 mock. 컨트롤러 단위: 서비스 mock + `supertest`.
- 통합: testcontainers 로 실제 Postgres. 인메모리 sqlite 로 대체 금지 (방언 차이로 거짓 통과).
- 마이그레이션에는 up/down 테스트 필수.

### 입력 검증 (rules/03)
- 컨트롤러 경계에서 DTO + class-validator. 서비스는 "검증된 입력" 만 받는다는 신뢰 경계.
- 쿼리 파라미터도 `ParseIntPipe`, `ParseUUIDPipe` 등으로 타입 강제.

---

## 검증 명령어 (계획)

```bash
# any 잔존 개수
grep -rn ": any" src/ --include="*.ts" | wc -l

# TypeScript strict 체크
npx tsc --noEmit

# 보안 패턴 스캔
grep -rn "process\.env\.\|console\.log.*token\|console\.log.*password" src/ --include="*.ts"

# SQL 연결 의심 패턴
grep -rnE "query\(.*\\\$\{" src/ --include="*.ts"

# 테스트
npm run test          # 단위
npm run test:e2e      # e2e
```

---

## 실험 순서

- [x] 01. Type Safety — DTO/Entity/Response 3계층 타입 SSOT
- [x] 02. Error Handling — Filter + Interceptor 표준 포맷
- [x] 03. Security — SQL injection · 시크릿 · 인증/인가 + 항상 계층 hook
- [x] 04. Tests — 단위 + 통합 (testcontainers) + 마이그레이션 up/down
- [x] 05. API Docs — Swagger auto-gen + drift 검출
- [x] 06. DB Migrations — up/down + 드라이런 + staging 부분적용
- [x] 07. Transaction Boundaries — 멀티-테이블 쓰기 탐지 + 테스트
- [x] 08. Structured Logging — Pino + 레이어별 일괄 instrument
- [x] 09. Contract Testing — Pact consumer-driven
- [x] 10. Property-based Testing — fast-check 로 경계 조건
- [x] 11. Risk-based Gate — PR 라벨 → 검증 강도 계층 (로컬 러너; CI 통합은 실험 14)
- [x] 12. Shift-Left Design Review — 기획서 단계 AI 리뷰 (recall 100% on 24 GT 항목, severity 67%)
- [x] 13. 리뷰 계층 자동화 — Stop hook 이식 (passthrough 4종 + block + 마커 재진입 차단 검증)
- [x] 14. PR 게이트 통합 — pr:gate(12.9s) + pre-push + GitHub Actions 3-job (CI 실 green 은 미측정)
- [ ] 15. Starter 번들 — 다른 NestJS 프로젝트로 이식 ← **다음**

진행하며 프론트랩처럼 추가 실험이 생길 수 있다.
