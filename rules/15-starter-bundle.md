# Rule 15: Starter 번들 (이식 가능 패키지)

## 목적
실험 01~14 의 산출물(hook · skill · scripts · workflow · rules SSOT)을 한 번에 다른 NestJS 프로젝트로 부어 넣을 수 있는 `starter/` 디렉토리를 만든다.
프론트랩 실험 16/20 의 starter 컨셉의 백엔드 이식.

## 산출

| 경로 | 내용 |
|---|---|
| `starter/.claude/` | hooks (guard-always-layer, auto-review) + skills (design-review) + settings.json |
| `starter/scripts/` | security-check, detect-multi-write, openapi 도구, risk:* , install-hooks, git-hooks/pre-push |
| `starter/.github/workflows/pr-gate.yml` | 3-job CI (gate-fast / gate-heavy / contract) |
| `starter/rules/*.md` | 01~14 규칙 SSOT 전체 |
| `starter/eslint.config.mjs` | ESLint v9 flat config |
| `starter/STARTER.md` | 이식 가이드 (전제 조건·절차·도메인 적응 포인트·점검표) |
| `scripts/transplant.sh` | starter → 대상 자동 복사 (--dry-run 지원) |
| `scripts/transplant-check.sh` | 대상이 NestJS 형상인지 사전 검증 |

## 규칙 체크리스트

- [ ] `starter/` 가 자기-완결: 외부 절대경로 의존 없음
- [ ] `transplant-check.sh` 가 `package.json` + `tsconfig.json` + `src/` 부재 시 exit 1
- [ ] `transplant.sh --dry-run` 이 실 변경 없이 행동만 출력
- [ ] 이식 후 핵심 hook 이 no-git 환경에서 graceful passthrough (exit 0)
- [ ] `install-hooks.sh` 가 git 미초기화 시 거절 (실수 방지)
- [ ] `STARTER.md` 에 도메인 적응 포인트(TypeORM→Prisma 등) 명시

## 검증 방법

```bash
# 가짜 NestJS 형상 디렉토리 생성
TMP=$(mktemp -d)
mkdir -p "$TMP/src"
echo '{"dependencies":{"@nestjs/core":"^11"}}' > "$TMP/package.json"
echo '{}' > "$TMP/tsconfig.json"
echo '// stub' > "$TMP/src/main.ts"

# 검증
bash scripts/transplant-check.sh "$TMP"   # exit 0
bash scripts/transplant.sh "$TMP" --dry-run
bash scripts/transplant.sh "$TMP"
ls "$TMP/.claude/" "$TMP/rules/"          # 자산 복사 확인
echo '{}' | node "$TMP/.claude/hooks/auto-review.mjs"  # exit 0 (no git)
```

## 한계

- `package.json` 의 scripts/devDependencies 머지는 **자동화 안 함** — 대상 프로젝트의 기존 키와 충돌 위험. STARTER.md 의 머지 블록을 보고 수동.
- TypeORM 가정 — Prisma 환경에선 `detect-multi-write.sh`, `guard-always-layer.mjs` 의 일부 정규식 수정 필요.
- 빈 NestJS 앱(`nest new`) 이 선행 — starter 자체엔 `src/` 구현체 없음.
