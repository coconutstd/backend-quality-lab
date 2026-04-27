# 실험 09: Contract Testing — 결과

## 요약

Pact v16 consumer-driven 방식으로 Users API 계약 테스트를 완전 구현.
Consumer(프론트) → 계약 파일 생성, Provider(백엔드) → testcontainers Postgres로 실제 앱 검증.
핵심 목표인 "필드 삭제 시 배포 전 감지"를 실제로 증명.

---

## 실행 결과

### test:pact:consumer (계약 생성)
```
PASS test/pact/users.consumer.pact.spec.ts
  Users API 계약 (Consumer)
    GET /users/:id
      ✓ 존재하는 사용자 조회 시 id, email, name 필드를 반환한다
      ✓ 존재하지 않는 사용자 조회 시 404와 error 코드를 반환한다
    POST /users
      ✓ 생성 성공 시 id, email, name 을 반환하며 password/passwordHash 는 미포함이다
Tests: 3 passed
```
→ `pacts/frontend-app-backend-quality-lab.json` 생성 확인.

### test:pact:provider (계약 검증)
```
Verifying a pact between frontend-app and backend-quality-lab

  GET /users/:id 요청          → 200 OK, body OK
  GET /users/not-exist 요청    → 404 OK, body OK
  POST /users 요청             → 201 OK, body OK

Tests: 1 passed
```

### 필드 삭제 시나리오 (실험 핵심 증명)
`UserResponseDto`의 `name` 필드 `@Expose()` 제거 후 Provider 테스트 실행:
```
GET /users/:id 요청   → has a matching body  FAILED
POST /users 요청      → has a matching body  FAILED

Failures:
  $ -> Actual map is missing the following keys: name
  $ -> Actual map is missing the following keys: name
```
응답 필드 삭제가 즉시 계약 위반으로 감지됨.

---

## 규칙 체크리스트

| 항목 | 결과 |
|---|---|
| Consumer 테스트 — 계약 정의 → `pacts/` JSON 생성 | PASS |
| Provider 테스트 — 실제 앱 응답 vs 계약 대조 | PASS |
| 계약 파일은 `.gitignore` 제외(git 추적 대상) | PASS |
| 고의 필드 삭제 시 Provider 테스트 fail | PASS (증명) |
| `npm test` 기본 suite에서 pact 테스트 분리 | PASS |
| B1: any 잔존 0개 | PASS (0개) |
| tsc --noEmit 오류 없음 | PASS |
| 기존 50개 테스트 회귀 없음 | PASS |

---

## 구현 내용

### 생성/수정 파일
- `rules/09-contract-testing.md` — 규칙 명세 신규 생성
- `test/pact/users.consumer.pact.spec.ts` — Consumer 계약 테스트 (PactV3 fluent chain)
- `test/pact/users.provider.pact.spec.ts` — Provider 검증 테스트 (Verifier + testcontainers)
- `test/jest-pact-consumer.json` — Consumer 전용 Jest 설정
- `test/jest-pact-provider.json` — Provider 전용 Jest 설정
- `pacts/frontend-app-backend-quality-lab.json` — 생성된 Pact 계약 파일 (SSOT)
- `package.json` — `test:pact:consumer` / `test:pact:provider` 스크립트 추가, `testPathIgnorePatterns`에 `test/pact/` 추가

### 기술 결정
- **PactV3 fluent chain** (`given().uponReceiving().withRequest().willRespondWith()`) — addInteraction 객체 스타일은 v2 API
- **별도 Jest config** (`jest-pact-consumer.json`) — 기본 `npm test`에서 pact 테스트 제외(Docker 없는 환경 고려)
- **testcontainers Postgres** — Provider state handler에서 실제 DB INSERT로 상태 설정. inMemory sqlite 금지(방언 차이)
- **MatchersV3.like()** — 타입 일치 검사(정확한 값이 아닌 타입으로 검증, 유연한 계약)

---

## 한계 및 개선 여지

- Pact Broker 없이 로컬 파일(pacts/) 기반으로만 운영 → CI 환경에서 Broker(Pactflow) 연동 시 버전 관리·선택적 배포(`can-i-deploy`) 가능
- Provider state handler가 raw SQL — 실제 프로젝트에서는 `UsersService.createUser()` 경유 권장 (DI 컨텍스트 내에서)
- Message Pact(이벤트 기반 계약)는 미구현 — 추후 실험에서 확장 가능

---

## 지연 발견 특성 해소 효과

| 발견 시점 | Before | After |
|---|---|---|
| 필드 삭제·타입 변경 | 런타임 or QA 단계에서 발견 | `test:pact:provider` 즉시 감지 |
| passwordHash 유출 | 코드 리뷰 의존 | Consumer 계약 자체에 해당 필드 미포함 |
| API 변경 사이드이펙트 | MSA 배포 후 발견 | CI 게이트에서 사전 차단 가능 |
