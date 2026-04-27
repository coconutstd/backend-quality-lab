# 실험 14: PR 게이트 통합 결과

## 개요

지금까지의 검증 도구를 `pr:gate` (fast) / `pr:gate:full` (CI 용) 두 단계로 합쳤다.
pre-push hook 로 로컬 차단 + GitHub Actions 워크플로우로 PR merge 차단.

git 도 본 실험에서 처음 초기화 (`git init -b main`).

## 산출물

| 파일 | 역할 |
|---|---|
| `package.json` | `pr:gate`, `pr:gate:full`, `hooks:install` 추가 |
| `scripts/git-hooks/pre-push` | 커밋 가능한 pre-push hook (게이트 호출 + opt-out) |
| `scripts/install-hooks.sh` | `scripts/git-hooks/*` → `.git/hooks/` 복사 설치기 |
| `.github/workflows/pr-gate.yml` | gate-fast → gate-heavy + contract 3-job |
| `rules/14-pr-gate.md` | 게이트 구조 SSOT |
| `.gitignore` | pacts/, .claude/cache/, *.tsbuildinfo 등 추가 |

## 검증 결과

### `npm run pr:gate` (fast) — 로컬

```
lint → typecheck → security:check → test → detect:multi-write → openapi:check
실 실행 시간: 12.857s (real)
- lint: ~0.7s
- typecheck: ~1.3s
- security:check: ~0.1s
- test: ~8.1s (jest 9 suites, 66 tests, all PASS — 단위 + 통합 일부)
- detect:multi-write: ~0.3s
- openapi:check: ~2s (openapi.json 재생성 후 diff 0)
```

목표 ≤ 15초 충족. 모든 단계 그린.

### pre-push hook

- `npm run hooks:install` → `.git/hooks/pre-push` 설치 확인 (`-rwxr-xr-x`)
- `SKIP_PR_GATE=1 .git/hooks/pre-push` → 우회 메시지 + exit 0
- 정상 경로(`.git/hooks/pre-push` 단독 실행) 는 `npm run pr:gate` 호출 → 위와 동일 13초 통과

### CI 워크플로우 (`.github/workflows/pr-gate.yml`)

3-job 구조:
1. `gate-fast` — `pr:gate` 만 (npm ci + 게이트)
2. `gate-heavy` (needs gate-fast) — `test:e2e` + `test:property` + `migration:dry` + Postgres service 컨테이너
3. `contract` (needs gate-fast) — `test:pact:consumer`

GitHub 미연결 상태이므로 실 green 측정은 별도. **워크플로우 파일 syntax 만 사전 검증** (yaml lint).

## 체크리스트 결과

| 항목 | 결과 |
|---|---|
| `npm run pr:gate` 정의 | PASS |
| `npm run pr:gate:full` 정의 | PASS |
| `hooks:install` 로 pre-push 설치 | PASS |
| `SKIP_PR_GATE=1` opt-out | PASS |
| `.github/workflows/pr-gate.yml` 3-job | PASS (실 green 미측정) |
| 로컬 `pr:gate` ≤ 15초 | PASS (12.857s) |

## 실험 11 (risk-based gate) 와의 관계

| 측면 | risk:gate (실험 11) | pr:gate (실험 14) |
|---|---|---|
| 트리거 | 사람이 라벨 달고 호출 | 자동 (pre-push, CI) |
| 강도 | 라벨별 차등 | 한 단계 (fast) + CI 한 단계 (full) |
| 위치 | 로컬 명령어 | 로컬 + CI |
| 목적 | 위험도에 맞춘 검증 압축 | 회귀 보호 baseline |

→ **두 게이트는 보완 관계**: PR 작성 중에는 `risk:gate -- --auto` 로 변경 위험에 맞춰 빠르게, 푸시·머지 시점엔 `pr:gate` 로 baseline 강제.

## 한계

- **로컬 `pr:gate` 가 일부 통합 테스트 포함**: `npm run test` 가 `test/*.integration.spec.ts` 도 실행해 testcontainers Docker 의존. Docker 미가용 환경에선 pre-push 빨강. 후속: jest project 분리 또는 fast subset 정의.
- **GitHub Actions 실 green 미측정**: 워크플로우 파일 작성 + syntax 검증까지. 첫 push 가 발생해야 측정 가능. 실험 15 (Starter 번들) 완성 후 첫 PR 에서 실측.
- **husky 미사용**: 의존성 0 으로 단순화했지만, 새 hook 종류 추가 시 `hooks:install` 재실행 필수. 협업 환경에선 husky 가 더 나을 수도.
- **pr:gate:full 미실측**: 이번 세션에서는 fast 만 실측. full 은 testcontainers 가 이미 단위 test 단계에서 실행되므로 추가 비용은 e2e + property + migration:dry 분량.
- **테스트 중복**: `npm run test` 가 이미 `users.property.spec.ts` 를 실행 → `pr:gate:full` 의 `test:property` 는 부분 중복. 게이트 가독성을 위해 유지하지만 후속 정리 가능.

## 다음 액션

- **실험 15 (Starter 번들)** — `.claude/` + scripts + git hooks + workflow + rules SSOT 를 다른 NestJS 프로젝트에 부어 넣을 수 있는 starter/ 디렉토리.
- **첫 GitHub push 후 워크플로우 실 green 측정** (배포/CI 트랙).
- **jest project 분리** — 단위 vs 통합 명확히 분리해 `pr:gate` 의 fast 성질 강화.
