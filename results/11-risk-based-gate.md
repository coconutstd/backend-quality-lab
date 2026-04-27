# 실험 11: Risk-based Gate 결과

## 개요

PR 변경 종류를 5개 라벨(`risk:read|write-single|tx|migration|contract`)로 분류해
검증 강도를 차등 적용하는 로컬 게이트 러너를 구현했다. 라벨 자동 제안 스크립트와
라벨→게이트 매핑 러너 두 축으로 이뤄진다.

GitHub 미연결 상태이므로 본 실험은 **로컬 게이트 러너**까지만 — PR 라벨 자동 부착·CI 워크플로우는 실험 14 에서 통합한다.

---

## 산출물

| 파일 | 역할 |
|---|---|
| `rules/11-risk-based-gate.md` | 라벨 정의 + 게이트 매핑 + 체크리스트 (SSOT) |
| `scripts/suggest-risk-label.mjs` | 변경분 분석 → 라벨 추천 (휴리스틱) |
| `scripts/run-risk-gate.mjs` | 라벨 → 매핑된 npm script 시퀀스 실행 |
| `package.json` 신규 스크립트 | `risk:suggest`, `risk:gate` |

---

## 라벨 → 게이트 매핑 (rules/11 과 동기화)

| 라벨 | 게이트 시퀀스 |
|---|---|
| `risk:read` | lint → typecheck → security:check |
| `risk:write-single` | + test + test:e2e |
| `risk:tx` | + detect:multi-write + test:property |
| `risk:migration` | + migration:dry |
| `risk:contract` | lint → typecheck → security:check → test → test:e2e + openapi:check + test:pact:consumer |

복수 라벨은 합집합 — 매핑된 게이트 중 중복은 한 번만 실행, 첫 실패 시 즉시 종료.

---

## 자동 제안 휴리스틱

`suggest-risk-label.mjs` 가 다음 패턴을 본다:

| 시그널 | 부여 라벨 |
|---|---|
| `migrations/` 경로 | `risk:migration` |
| `*.entity.ts` 변경 | `risk:migration` (스키마 영향) |
| 컨트롤러에 `@Post/@Put/@Patch/@Delete` 추가 또는 서비스에 `.save/.insert/.update/.delete` | `risk:write-single` |
| `QueryRunner` / `DataSource.transaction` / `@Transaction` 등장 | `risk:tx` |
| 한 메서드 chunk 안에 `.save/.insert/.update/.delete` ≥ 2 개 + 트랜잭션 패턴 부재 | `risk:tx` |
| `*.controller.ts` 의 `@Api*` 데코레이터 / `dto/*.dto.ts` / `pacts/` / `openapi.json` | `risk:contract` |
| 위 시그널 모두 부재 + 비-쓰기 경로만 | `risk:read` |
| 시그널 0건 (불명확) | `risk:tx` 로 보수적 fallback (경고 로그) |

---

## 검증 결과

### 시나리오 1: 컨트롤러 수정 → 다중 라벨 추천

```bash
$ npm run risk:suggest -- --files=src/users/users.controller.ts,migrations/1714000000001-AddUserProfiles.ts --json
{
  "labels": ["risk:contract", "risk:migration", "risk:tx", "risk:write-single"],
  "fallback": false,
  "files": [...]
}
```

복수 시그널이 정확히 잡혔다. 한 PR 이 컨트롤러 + 마이그레이션을 동시에 건드리면 가장 강한 게이트가 합집합으로 적용된다.

### 시나리오 2: 라벨별 게이트 시퀀스 (dry-run)

```bash
$ npm run risk:gate -- --label=risk:read --dry-run
[run-risk-gate] 실행할 게이트: lint → typecheck → security:check

$ npm run risk:gate -- --label=risk:tx,risk:contract --dry-run
[run-risk-gate] 실행할 게이트: lint → typecheck → security:check → test → test:e2e
                              → detect:multi-write → test:property → openapi:check → test:pact:consumer
```

복수 라벨 합집합 정상. 중복 게이트(`lint`, `typecheck` 등)는 한 번만 실행.

### 시나리오 3: 실제 게이트 실행 — 게이트가 사전 드리프트 적발

```bash
$ npm run risk:gate -- --label=risk:read
[run-risk-gate] ▶ lint
  ESLint couldn't find an eslint.config.(js|mjs|cjs) file.
  From ESLint v9.0.0, the default configuration file is now eslint.config.js.
[run-risk-gate] ✗ lint 실패 (0.6s, exit 2)
[run-risk-gate] 게이트 실패: lint (총 0.6s)
```

→ **실험 11 의 첫 실 발견**: 프로젝트에 `eslint.config.*` 가 없어 `lint` script 가 항상 깨져 있었다.
지금까지 누구도 lint 게이트를 단독 실행하지 않아 묻혀 있던 사전 드리프트.
`typecheck` 와 `security:check` 는 단독 실행 시 정상 통과:

```bash
$ npm run typecheck   # tsc --noEmit, 오류 없음
$ npm run security:check
  --- CORS: origin '*' 금지 검사 --- 위반 0
  --- Rate Limit ThrottlerModule --- 등록 2
  --- JwtAuthGuard APP_GUARD --- 등록 7
```

---

## 체크리스트 결과

### 명세 (rules/11)
| 항목 | 결과 |
|---|---|
| 5개 라벨 정의 | PASS |
| 게이트 매핑 테이블 | PASS |
| 라벨 미부착 → `risk:tx` fallback | PASS (suggest 의 `fallback: true` 로 표시) |
| 복수 라벨 합집합 | PASS (run-risk-gate 의 `unionGates`) |

### 자동 제안 (suggest)
| 항목 | 결과 |
|---|---|
| migrations/ 변경 → `risk:migration` | PASS |
| QueryRunner / 다중 쓰기 → `risk:tx` | PASS |
| 비-`@Get` 데코레이터 → `risk:write-single` 이상 | PASS |
| 컨트롤러 `@Api*` / dto / pacts / openapi.json → `risk:contract` | PASS |
| 비-쓰기 경로만 → `risk:read` | PASS |

### 게이트 실행 (run-risk-gate)
| 항목 | 결과 |
|---|---|
| 라벨 → 게이트 시퀀스 매핑 정확 | PASS |
| 단일/복수 라벨 합집합 처리 | PASS |
| 첫 실패 시 즉시 종료 + 어느 게이트 왜 실패했는지 출력 | PASS |
| 라벨 없이 호출 시 에러 (--auto 미사용) | PASS |
| 알 수 없는 라벨 → exit 2 | PASS |

---

## 한계 및 후속 과제

- **라벨 자동 제안은 휴리스틱.** `multiWriteInOneMethod` 의 메서드 분리는 정규식 기반이라 데코레이터·중첩 함수 등에서 오탐/누락 가능. 사람의 최종 승인 필요 — `--auto` 는 어디까지나 추천.
- **`risk:read` 정의가 좁다.** 인덱스 추가/캐싱 도입처럼 조회만 건드려도 성능 영향이 있는 케이스는 별도 라벨(`risk:perf`) 로 분리해야 할 수 있음 — Phase D 후보.
- **`detect:multi-write` 는 파일 단위 휴리스틱.** 멀티 메서드 코디네이션 누락은 못 잡는다 — 실험 12 의 shift-left design review 영역.
- **GitHub 미연결.** 본 실험은 로컬 러너만. PR 라벨 자동 적용·GitHub Actions 통합은 실험 14 에서.
- **사전 드리프트 — `eslint.config.*` 부재로 lint 게이트 항상 빨강.** 실험 11 이 발견했지만 수정은 별도 PR 로 분리하는 것이 맞음 (라벨 `risk:contract` 또는 별도 `chore:tooling`).

### 후속 조치 (실험 11 직후)

`eslint.config.mjs` 를 추가해 lint 게이트 정상화. 코드 무수정으로 통과 — 실제 위반은 없었고 단지 ESLint v9 flat config 마이그레이션이 누락돼 있던 것.

```bash
$ npm run risk:gate -- --label=risk:read
[run-risk-gate] ✓ lint (0.7s)
[run-risk-gate] ✓ typecheck (1.3s)
[run-risk-gate] ✓ security:check (0.1s)
[run-risk-gate] 모든 게이트 통과 (총 2.2s)
```

이로써 risk:read 게이트의 실제 비용이 확정됨 — 약 **2.2초**. 매 PR 마다 풀 게이트(test:e2e + property + migration:dry 포함, 분 단위) 대신 조회 PR 은 2 초로 끝낼 수 있다는 것이 본 실험의 핵심 주장 검증.

---

## 수치 요약

| 항목 | 값 |
|---|---|
| 라벨 수 | 5 |
| 자동 제안 시그널 종류 | 7 |
| 게이트 종류 | 9 (lint, typecheck, security:check, test, test:e2e, detect:multi-write, test:property, migration:dry, openapi:check, test:pact:consumer) |
| 신규 npm script | 2 (`risk:suggest`, `risk:gate`) |
| 실험으로 발견된 사전 드리프트 | 1건 (eslint.config 부재) |
