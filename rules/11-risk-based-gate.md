# Rule 11: Risk-based Gate (Backend)

## 목적
모든 PR 에 동일한 게이트(테스트 풀세트 + 마이그레이션 검증 + property test)를 강제하면
조회 한 줄 수정에도 수십 분 CI 시간이 든다.
PR 의 **변경 종류** 를 라벨로 분류해 검증 강도를 차등 적용한다 — 위험할수록 강하게, 안전할수록 빠르게.

백엔드 고유 위험(비가역성·지연 발견·파급 효과)은 라벨로 명시화돼야 검증 비용을 합리적으로 압축할 수 있다.

---

## 라벨 정의

| 라벨 | 의미 | 트리거 패턴 |
|---|---|---|
| `risk:read` | 조회 전용 (GET 핸들러·DTO·문서) | 변경 파일 전부 비-쓰기 경로. 컨트롤러는 `@Get` 만, 서비스는 `find*`/`get*` 만 추가/수정 |
| `risk:write-single` | 단일 테이블 쓰기 | 단일 리포지토리/엔티티에 `save`/`insert`/`update`/`delete` 한 번만 |
| `risk:tx` | 다중 테이블 쓰기 또는 트랜잭션 코드 변경 | 한 메서드에서 복수 `save`/`insert`/`update` 호출, 또는 `QueryRunner`/`DataSource.transaction` 신규/수정 |
| `risk:migration` | 스키마 변경 | `migrations/` 디렉토리 변경, 엔티티의 컬럼 추가/삭제/타입 변경 |
| `risk:contract` | 외부 계약 변경 | 컨트롤러 응답 DTO·OpenAPI 스키마·Pact 인터랙션 변경 |

> 한 PR 이 여러 라벨을 가질 수 있다 — 가장 강한 게이트가 적용된다.
> 라벨이 하나도 없으면 `risk:tx` 로 간주(보수적 기본값).

---

## 라벨별 게이트 매핑

| 게이트 | read | write-single | tx | migration | contract |
|---|:-:|:-:|:-:|:-:|:-:|
| `lint` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `typecheck` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `security:check` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `test` (단위) | — | ✅ | ✅ | ✅ | ✅ |
| `test:e2e` (testcontainers) | — | ✅ | ✅ | ✅ | ✅ |
| `detect:multi-write` | — | — | ✅ | ✅ | — |
| `test:property` | — | — | ✅ | ✅ | — |
| `migration:dry` | — | — | — | ✅ | — |
| `openapi:check` | — | — | — | — | ✅ |
| `test:pact:consumer` | — | — | — | — | ✅ |

원칙:
- **read** 는 정적 검사만 — 컴파일·린트·보안 패턴 grep 까지.
- **write-single** 부터 통합 테스트 강제 (testcontainers 실제 Postgres).
- **tx** 부터 다중 쓰기 탐지·property 검증 강제.
- **migration** 은 dry-run 으로 SQL 미리 확인.
- **contract** 는 OpenAPI drift + Pact consumer 갱신.

---

## 규칙 체크리스트

### 명세
- [ ] 5개 라벨이 정의됨 (`risk:read|write-single|tx|migration|contract`)
- [ ] 각 라벨이 어느 게이트를 요구하는지 매핑 테이블이 명시됨
- [ ] 라벨 미부착 시 `risk:tx` 로 fallback (안전한 쪽으로)
- [ ] 한 PR 에 복수 라벨 → 모든 매칭 게이트의 합집합 실행

### 자동 제안
- [ ] `scripts/suggest-risk-label.mjs` — `git diff --name-only` 와 패치 본문을 분석해 라벨 후보 출력
- [ ] migrations/ 변경 → `risk:migration` 자동 추가
- [ ] `QueryRunner` / `DataSource.transaction` / 한 메서드 내 복수 쓰기 → `risk:tx`
- [ ] 비-`@Get` 데코레이터 추가 → `risk:write-single` 이상
- [ ] 컨트롤러 응답 DTO / `*.controller.ts` Swagger 데코레이터 변경 → `risk:contract`
- [ ] 외 비-쓰기 경로만 → `risk:read`

### 게이트 실행
- [ ] `scripts/run-risk-gate.mjs` — 라벨을 받아 매핑된 npm script 시퀀스 실행
- [ ] 단일 라벨 / 복수 라벨 모두 처리
- [ ] 한 게이트 실패 시 즉시 종료 + 어느 게이트가 왜 실패했는지 출력
- [ ] 라벨 없이 호출되면 `risk:tx` 적용 + 경고 메시지

### npm scripts
- [ ] `npm run risk:suggest` — 현재 변경분에 대한 라벨 추천 출력
- [ ] `npm run risk:gate -- --label=risk:tx` — 라벨에 맞는 게이트 실행
- [ ] `npm run risk:gate -- --auto` — 자동 제안 라벨로 게이트 실행

---

## 검증 방법

```bash
# 시나리오 1: 조회 전용 변경 → read 추천
echo "// trivial doc" >> src/users/users.controller.ts  # @Get 핸들러 코멘트
npm run risk:suggest
# 기대: risk:read

# 시나리오 2: migrations/ 변경 → migration 강제
touch migrations/9999999999999-Test.ts
npm run risk:suggest
# 기대: risk:migration

# 시나리오 3: tx 게이트 실행
npm run risk:gate -- --label=risk:tx
# 기대: lint + typecheck + security:check + test + test:e2e + detect:multi-write + test:property 순차 실행
```

---

## 한계 (results 에 기록)

- 라벨 자동 제안은 **휴리스틱** — 사람의 최종 승인 필요. 자동 적용은 위험.
- `risk:read` 의 정의가 좁음 — 캐싱 추가/인덱스 변경처럼 조회만 건드려도 성능 영향이 있는 케이스는 포함 안 됨.
- 단일 메서드에서 트랜잭션 없이 복수 쓰기 → `detect:multi-write` 가 잡지만, 멀티 메서드 코디네이션 누락은 이 게이트로 안 잡힘 (실험 12 의 shift-left 영역).
- GitHub 미연결 상태이므로 본 실험은 로컬 게이트 러너만 구현. PR 라벨 자동 적용 워크플로우는 실험 14 에서 통합.
