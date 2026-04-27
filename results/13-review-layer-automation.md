# 실험 13: 리뷰 계층 자동화 (Stop hook 이식) 결과

## 개요

프론트랩 실험 19 의 `auto-simplify.mjs` Stop hook 을 백엔드로 이식.
Claude 턴이 끝날 때 변경분이 있으면 `decision:block` 으로 simplify 스킬 + `risk:gate` 호출을 강제한다.

## 산출물

| 파일 | 역할 |
|---|---|
| `.claude/hooks/auto-review.mjs` | Stop 훅 본체 (이식판) |
| `.claude/settings.json` | `Stop` 훅 등록 (PreToolUse 와 병행) |
| `rules/13-review-layer-automation.md` | 이식 규칙 + 차이점 + 체크리스트 |

## 검증 결과

### passthrough 4종 (비-git 환경, exit 0 + 무출력)

| 케이스 | payload / 환경 | 결과 |
|---|---|---|
| 재진입 방지 | `{"stop_hook_active":true}` | PASS exit 0 |
| 서브에이전트 종료 | `{"hook_event_name":"SubagentStop"}` | PASS exit 0 |
| opt-out | `LAB_SKIP_REVIEW=1` + `{}` | PASS exit 0 |
| no-git | `{}` (백엔드 랩 cwd) | PASS exit 0 |

### block 경로 (격리 git repo)

```
TMP=$(mktemp -d) → cp hook → git init → 파일 변경 → echo '{}' | node auto-review.mjs
```

출력:
```json
{"decision":"block","reason":"🔁 auto-review hook — 이번 턴에서 백엔드 코드가 변경되었습니다.\n\n다음을 수행하세요:\n  1) `simplify` 스킬을 호출 (Skill tool, skill=\"simplify\")\n  2) 스킬이 reuse / quality / efficiency 관점으로 변경분을 리뷰하고 필요 시 수정\n  3) 수정 후 `npm run risk:gate -- --auto` 로 회귀 확인 (실험 11)\n\n대상 파일 (3개):\n  - .claude/hooks/auto-review.mjs\n  - a.ts\n  - b.ts\n\n지문: 808f559763b93b31\n스킵이 필요하면 환경변수 LAB_SKIP_REVIEW=1 로 Claude Code 를 재시작하세요."}
```

block 후 같은 변경분 재호출 → 마커 (`reviewed-808f559763b93b31`) 존재 → exit 0 + 무출력. **재진입 차단 동작 확인**.

### 체크리스트

| 항목 | 결과 |
|---|---|
| `.claude/hooks/auto-review.mjs` 작성 | PASS |
| `.claude/settings.json` Stop 등록 | PASS |
| passthrough 4종 exit 0 | PASS |
| 변경 발생 시 `decision:block` JSON 출력 + 안내 메시지 | PASS |
| 마커 캐시로 재진입 차단 | PASS |
| 7일 TTL + 하루 1회 prune | 구현됨 (실측은 시간 경과 필요) |

## 프론트랩 → 백엔드 이식 차이 정리

| 항목 | 프론트 | 백엔드 | 이유 |
|---|---|---|---|
| 파일명 | `auto-simplify.mjs` | `auto-review.mjs` | risk:gate 도 호출하므로 일반화 |
| 코드 확장자 | `.tsx?` `.jsx?` `.mjs` `.cjs` `.css` | `.ts` `.mjs` `.cjs` `.js` | 백엔드는 JSX/CSS 없음 |
| 무시 디렉토리 | (암묵적) | `pacts/` `coverage/` 명시 | Pact·Jest 산출물이 노이즈 |
| 마커 prefix | `simplified-` | `reviewed-` | 의미 일반화 |
| 회귀 명령어 | `npm run pr:gate` | `npm run risk:gate -- --auto` | 실험 11 연결 |

## 실 환경 첫 트리거 (실험 14 직후)

실험 14 에서 `git init` 직후, Claude 턴 종료 시 hook 이 실 환경에서 처음 발화.

```
🔁 auto-review hook — 이번 턴에서 백엔드 코드가 변경되었습니다.
대상 파일 (40개):
  - .claude/hooks/auto-review.mjs
  - .claude/hooks/guard-always-layer.mjs
  - eslint.config.mjs
  - migrations/...
  - src/...
  ... +20 more
지문: b8484fd3ea353e7c
```

**예상치 못한 동작**: 40개 파일이 잡힘. 실제 이번 턴 변경분(rules/14·results/14·CI yml 등)이 아닌, **git init 직후 모든 파일이 untracked → diff HEAD 가 전체 작업트리** 로 인식된 결과.

**의의**:
- hook 은 명세대로(`git diff HEAD` + 미추적) 동작 — 버그 아님.
- 하지만 hook 의 안내 메시지("이번 턴에서 변경") 는 사용자/Claude 가 "마지막 턴에 Edit 한 파일" 로 오해하기 쉬움.
- 실 환경에서는 첫 커밋 전엔 항상 이런 over-trigger 발생.

**대응**:
- **베이스라인 커밋** (`git commit -m "chore: initial baseline"`) 후엔 `git diff HEAD` 가 비어 hook 이 net-new 변경만 인식. 검증: 커밋 후 `git diff --name-only HEAD | wc -l` = 0.
- 후속 개선 후보: hook 에 "**세션 시작 시점 SHA 기록 → 그 이후 변경만 비교**" 패턴 — 세션 도중 사용자가 직접 `git checkout` 한 파일을 hook 이 자기 변경으로 오인하는 케이스도 함께 해결.
- 안내 메시지 개선: "이번 턴에서 변경" → "현재 작업트리에 미커밋 변경이 N개 있습니다" 가 더 정확.

## 한계

- **백엔드 랩 git 미설정** — 실험 14 에서 `git init` + 베이스라인 커밋으로 해소.
- **마커 캐시 prune 미실측** — TTL 7일/하루 1회 prune 로직은 구현했지만 실측은 시간 경과 후 가능. 단위 테스트로 시간 모킹은 후속.
- **block 메시지 의존성** — Claude 가 `simplify` 스킬을 안 부르고 다른 액션을 하면 hook 의 효과가 상실. 본 이식 단계에서는 검증 안 함 — 실험 14 에서 PR 게이트로 사후 보강.
- **지문 충돌 가능성** — sha1 16자 prefix(64bit) 의 충돌 확률은 무시할 수준이지만 이론적으로 가능. 운영 영향 미미.

## 다음 액션

- **실험 14 (PR 게이트 통합)**: `npm run pr:gate` = lint + typecheck + test + test:e2e + openapi:check + migration:dry. pre-push 차단 + GitHub Actions. git init 도 이때.
- **실험 15 (Starter 번들)**: `.claude/` + 게이트 스크립트를 다른 NestJS 프로젝트로 이식 가능한 starter/ 디렉토리.
