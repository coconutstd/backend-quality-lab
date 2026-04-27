# Backend Quality Lab — 실험 로드맵

프론트랩 (`ai-quality-lab`) 의 01~20 에 대응하는 백엔드판 실험 계획.
세 가지 축으로 분류:

- **[구조]** — 검증을 자동화 (전략 1)
- **[범위]** — 위험도 기반 검증 강도 (전략 2)
- **[시점]** — Shift Left (전략 3)
- **[이식]** — 프론트랩에서 검증된 메커니즘을 백엔드로 이식

---

## Phase A · 능력 검증 (AI 가 품질 항목을 한 번에 잘하나)

### 01. Type Safety — [구조]
DTO / Entity / Response 3 계층 타입 SSOT. `any` 제로.
- 산출: `src/*/dto/*.ts` + `class-validator` 데코레이터 + `ValidationPipe` 전역
- 검증: `tsc --noEmit` + grep any = 0

### 02. Error Handling — [구조]
도메인 예외 계층 + 전역 ExceptionFilter + 표준 에러 응답 포맷.
- 산출: `common/filters/all-exceptions.filter.ts`, 도메인 예외 클래스
- 검증: supertest 로 각 에러 분기 응답 포맷 검증

### 03. Security — [구조]
SQL Injection · 시크릿 · 가드 누락 차단. 항상 계층 hook 도입.
- 산출: `.claude/hooks/guard-always-layer.mjs` + 전역 JWT 가드 + ConfigModule
- 검증: hook 단위 테스트 + grep 위반 0

### 04. Tests — [구조]
단위 + 통합 (testcontainers) + 마이그레이션 up/down.
- 산출: `test/` 레이어 분리, testcontainers 셋업
- 검증: `npm run test:e2e` 통과, sqlite 의존 0

### 05. API Docs — [구조]
`@nestjs/swagger` auto-gen + drift check.
- 산출: Swagger UI + openapi.json 생성 스크립트 + CI 에서 스냅샷 비교
- 검증: 컨트롤러 수정 시 openapi diff 가 PR 코멘트로

### 06. DB Migrations — [범위]
TypeORM 마이그레이션 up/down + 드라이런 + staging 부분 적용.
- 산출: `migrations/`, `npm run migration:dry`, staging 배치 적용 워크플로우
- 검증: 마이그레이션 회전 테스트 통과, synchronize: true 금지

### 07. Transaction Boundaries — [범위]
여러 테이블 쓰기 구간 탐지 + 테스트 강제.
- 산출: `@Transactional` 데코레이터 or QueryRunner 유틸 + lint rule
- 검증: 멀티 쓰기 서비스에 트랜잭션 없으면 PR 게이트 fail

### 08. Structured Logging — [구조]
Pino + requestId 전파 + 레이어별 일괄 instrumentation.
- 산출: `LoggerModule`, `RequestIdMiddleware`, `LoggingInterceptor`
- 검증: 모든 요청이 requestId 로 trace 가능, console.log 0

---

## Phase B · 검증 비용 압축 (백엔드 고유)

### 09. Contract Testing — [구조]
Pact consumer-driven. 프론트 / 다른 서비스 기대 스펙이 깨지면 fail.
- 산출: `test/pact/*.spec.ts` + CI pact broker (또는 파일 공유)
- 검증: 고의로 응답 필드 삭제 → contract test 빨간색

### 10. Property-based Testing — [구조]
`fast-check` 로 도메인 불변식 표현.
- 산출: 핵심 도메인 함수에 property spec
- 검증: 경계 조건 자동 생성 — 기존 단위로 못 잡던 버그 포착 사례 1건 이상

### 11. Risk-based Gate — [범위]
PR 라벨 (`risk:read`, `risk:write-single`, `risk:tx`, `risk:migration`) 에 따라 요구 게이트 차등.
- 산출: `.github/workflows/pr-gate.yml` + 라벨 자동 제안 스크립트
- 검증: 조회 전용 PR 은 빠르게, 마이그레이션 PR 은 staging 검증까지 강제

### 12. Shift-Left Design Review — [시점]
기획서 / PRD 를 AI 에 입력 → 트랜잭션 누락·보안 구멍·엣지케이스 후보 출력.
- 산출: `.claude/skills/design-review` + 프롬프트 템플릿
- 검증: 시뮬레이션 케이스 3건에서 미리 잡힌 이슈 vs 실제 PR 에서 발견된 이슈 대조

---

## Phase C · 시스템화 (자동화 · 재현성)

### 13. 리뷰 계층 자동화 — [이식]
프론트 실험 19 의 Stop hook + diff 지문 이식.
- 산출: `.claude/hooks/auto-simplify.mjs` (backend 버전)
- 검증: 턴 종료 시 자동 트리거 측정

### 14. PR 게이트 통합 — [이식]
프론트 실험 14 를 백엔드 명령어로.
- 산출: `npm run pr:gate` = lint + typecheck + test + test:e2e + openapi:check + migration:dry
- 검증: pre-push 차단 + GitHub Actions green 실측

### 15. Starter 번들 — [이식]
다른 NestJS 프로젝트에 통째 이식 가능한 `starter/` 디렉토리.
- 산출: `starter/.claude/` + 설정 템플릿 + 이식 README
- 검증: 빈 NestJS 앱에 부어서 pr:gate 녹색

---

## Phase D · 탐색 (열린 질문)

아직 확정 실험 아님 — 각 항목은 Phase A~C 진행 중 하나 이상이 자연스럽게 연결되면 승격:

- **이벤트 스키마 레지스트리** — Kafka/RabbitMQ 토픽 스키마 drift 차단
- **성능 게이트** — p95 쿼리 시간 SLO, k6 부하 테스트 CI
- **의존성 취약점** — `npm audit` + Renovate + SBOM
- **Runbook 자동 생성** — 아키텍처 입력 → 장애 시나리오 + 대응 절차

---

## 명명 규칙

| 종류 | 경로 |
|---|---|
| 규칙 명세 | `rules/0N-<slug>.md` |
| 실험 결과 | `results/0N-<slug>.md` |
| hook | `.claude/hooks/<purpose>.mjs` |
| SSOT 규칙 | `.claude/rules/<layer>.mjs` |
| skill | `.claude/skills/<name>/SKILL.md` |
| 스크립트 | `.claude/scripts/<verb>-<noun>.mjs` |
