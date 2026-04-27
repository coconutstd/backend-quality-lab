# Rule 14: PR 게이트 통합

## 목적
지금까지 만든 검증 도구(lint/typecheck/security/test/detect:multi-write/openapi:check/test:e2e/test:property/migration:dry/pact) 를 **두 단계의 게이트** 로 합친다.

- **fast (`pr:gate`)** — 로컬·pre-push 용. Docker 불필요. 약 10~15초.
- **full (`pr:gate:full`)** — CI 용. testcontainers·migration dry-run 포함. 분 단위.

게이트 통과 못한 코드는 푸시 차단(pre-push) + PR merge 차단(GitHub Actions required check).

## 게이트 구성

### fast (`npm run pr:gate`)
```
lint → typecheck → security:check → test → detect:multi-write → openapi:check
```
- Docker / 외부 시스템 의존 없음
- 단위 + 일부 통합 테스트(testcontainers 가 로컬 Docker 사용 가능 시 자동 실행)
- 목표 시간: ≤ 15초

### full (`npm run pr:gate:full`)
```
pr:gate → test:e2e → test:property → migration:dry
```
- testcontainers 통합 + property + migration dry-run
- 목표 시간: ≤ 3분

## pre-push 차단

- `scripts/git-hooks/pre-push` — 푸시 전에 `npm run pr:gate` (fast) 실행
- 설치: `npm run hooks:install` 한 번
- 우회: `SKIP_PR_GATE=1 git push` (긴급 핫픽스 등 — 의식적 사용)

## CI (`.github/workflows/pr-gate.yml`)

3개 job 분할로 fail-fast:

| job | 의존 | 내용 |
|---|---|---|
| `gate-fast` | — | `npm ci` + `npm run pr:gate` |
| `gate-heavy` | gate-fast | `test:e2e` + `test:property` + `migration:dry` (Postgres service 컨테이너) |
| `contract` | gate-fast | `test:pact:consumer` |

PR merge 차단 = `gate-fast` + `gate-heavy` + `contract` 모두 green.

## 규칙 체크리스트

- [ ] `npm run pr:gate` 정의 (fast)
- [ ] `npm run pr:gate:full` 정의 (full)
- [ ] `npm run hooks:install` 로 `.git/hooks/pre-push` 설치
- [ ] `SKIP_PR_GATE=1` opt-out 동작
- [ ] `.github/workflows/pr-gate.yml` 3-job 구조 (fast / heavy / contract)
- [ ] 로컬 `pr:gate` 실행 시간 ≤ 15초

## 검증 방법

```bash
# 로컬 fast
time npm run pr:gate                     # 목표 ≤ 15초

# pre-push 우회
SKIP_PR_GATE=1 .git/hooks/pre-push       # exit 0, "우회" 메시지

# CI 는 GitHub 푸시 후 Actions 탭에서 확인 (gate-fast → gate-heavy → contract)
```

## 한계

- **로컬 `pr:gate` 가 일부 통합 테스트(testcontainers)를 포함**: jest 의 testRegex 가 `test/*.integration.spec.ts` 까지 매칭하기 때문. 이 케이스에서는 Docker 미가용 환경에서 `pr:gate` 가 빨강. 후속: jest project 분리 또는 pre-push 전용 fast subset(`jest --testPathIgnorePatterns="integration"`).
- **GitHub Actions 미실측**: 본 실험은 워크플로우 파일 작성까지. 첫 push 후 실 green 확인은 별도.
- **husky 미사용**: 직접 git hooks 복사 방식. 신규 hook 추가 시 `hooks:install` 재실행 필요. 의존성 0이라는 트레이드오프.
