# Rule 13: 리뷰 계층 자동화 (Backend) — Stop hook 이식

## 목적
실험 11(risk:gate) 과 실험 12(design-review) 는 **사람이 명시 호출** 해야 한다.
Stop 훅으로 Claude 턴이 끝나는 시점에 **변경분이 있으면 자동으로 리뷰 단계** 를 강제한다.
프론트랩 실험 19 의 `auto-simplify.mjs` 를 백엔드 패턴으로 이식.

## 동작

1. Claude 턴 종료(Stop 이벤트) 시 stdin 으로 payload 수신
2. 다음 조건 모두 만족하면 `decision: block` 으로 다음 턴에 리뷰 작업을 강제:
   - `stop_hook_active` 가 false (재진입 아님)
   - `hook_event_name` 이 `SubagentStop` 이 아님
   - `LAB_SKIP_REVIEW=1` opt-out 환경변수 없음
   - 현재 디렉토리가 git work tree
   - `git diff --name-only HEAD` + 미추적 파일 중 백엔드 코드 확장자 변경분 ≥ 1개
   - 같은 변경 지문(fingerprint) 으로 마커가 캐시에 없음
3. block 시 안내 메시지에 다음 3단계 적시:
   1) `simplify` 스킬 호출
   2) 스킬이 reuse/quality/efficiency 관점으로 리뷰 + 필요 시 수정
   3) `npm run risk:gate -- --auto` 로 회귀 확인 (실험 11 연결)
4. 마커는 `.claude/cache/reviewed-<fingerprint>` — 같은 변경분 재진입 시 passthrough.

## 프론트랩과의 차이

| 항목 | 프론트 (auto-simplify.mjs) | 백엔드 (auto-review.mjs) |
|---|---|---|
| 파일명 | `auto-simplify.mjs` | `auto-review.mjs` (이름 일반화 — risk:gate 도 호출) |
| 코드 확장자 | `.tsx?` `.jsx?` `.mjs` `.cjs` `.css` | `.ts` `.mjs` `.cjs` `.js` |
| 무시 디렉토리 | (암묵적) | `node_modules` `dist` `coverage` `pacts` `.claude/cache` 명시 |
| 마커 prefix | `simplified-` | `reviewed-` |
| 회귀 명령어 | `npm run pr:gate` (실험 14) | `npm run risk:gate -- --auto` (실험 11; pr:gate 는 14 에서) |
| 비-git 환경 | 통과 | 통과 (백엔드 랩 부트스트랩 단계 graceful) |

## 규칙 체크리스트

- [ ] `.claude/hooks/auto-review.mjs` 작성
- [ ] `.claude/settings.json` 의 Stop 훅 등록
- [ ] passthrough 4종 (`stop_hook_active`, `SubagentStop`, `LAB_SKIP_REVIEW=1`, no-git) exit 0
- [ ] 변경 발생 시 `decision:block` JSON 출력 + 안내 메시지
- [ ] 마커 캐시(`.claude/cache/reviewed-*`) 로 재진입 차단
- [ ] 7일 TTL prune (하루 1회)

## 검증 방법

```bash
# 비-git 환경에서 4종 passthrough
echo '{"stop_hook_active":true}' | node .claude/hooks/auto-review.mjs   # exit 0
echo '{"hook_event_name":"SubagentStop"}' | node .claude/hooks/auto-review.mjs  # exit 0
LAB_SKIP_REVIEW=1 echo '{}' | node .claude/hooks/auto-review.mjs        # exit 0
echo '{}' | node .claude/hooks/auto-review.mjs                          # exit 0

# 격리된 git repo 에서 block + 마커
TMP=$(mktemp -d); cp .claude/hooks/auto-review.mjs "$TMP/"
cd "$TMP" && git init -q && git config user.email t@t && git config user.name t \
  && echo init > a.ts && git add . && git commit -qm i \
  && echo changed > a.ts \
  && echo '{}' | node auto-review.mjs   # decision:block
```

## 한계

- 백엔드 랩 자체가 아직 git 미설정 — 본 hook 은 실 환경에서 트리거되려면 `git init` 필요. 실험 14 (PR 게이트) 와 함께 git 도입.
- 마커 prune 은 mtime 기준 7일 TTL, 하루 1회 — git repo 가 매우 활발하면 캐시가 누적될 수 있음 (현재 영향 미미).
- 이 hook 이 자기 자신 (`.claude/hooks/auto-review.mjs`) 의 변경도 트리거 대상에 포함 — 의도된 동작 (hook 개발 시 즉시 검증).
