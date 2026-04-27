# Backend Quality Starter

`backend-quality-lab` 의 실험 01~14 산출물을 다른 NestJS 프로젝트로 한 번에 이식하는 번들.

## 무엇이 들어 있나

| 경로 | 출처 실험 | 역할 |
|---|---|---|
| `.claude/hooks/guard-always-layer.mjs` | 03 | Write/Edit 시 B1~B6 항상 계층 정적 차단 |
| `.claude/hooks/auto-review.mjs` | 13 | Stop hook — simplify + risk:gate 자동 트리거 |
| `.claude/skills/design-review/SKILL.md` | 12 | 기획서 6축 리뷰 슬래시 스킬 |
| `.claude/settings.json` | 03/13 | hook 등록 (PreToolUse + Stop) |
| `scripts/security-check.sh` | 03 | CORS · throttle · default-deny 가드 등록 검사 |
| `scripts/detect-multi-write.sh` | 07 | 트랜잭션 없는 멀티 쓰기 패턴 탐지 |
| `scripts/generate-openapi.ts` + `check-openapi-drift.sh` | 05 | OpenAPI 자동 생성 + drift 검출 |
| `scripts/suggest-risk-label.mjs` | 11 | 변경분 → risk:* 라벨 추천 |
| `scripts/run-risk-gate.mjs` | 11 | 라벨 → 게이트 시퀀스 실행 |
| `scripts/install-hooks.sh` + `git-hooks/pre-push` | 14 | pre-push 게이트 설치기 |
| `.github/workflows/pr-gate.yml` | 14 | gate-fast / gate-heavy / contract 3-job |
| `eslint.config.mjs` | 14 | ESLint v9 flat config (백엔드 기본형) |
| `rules/*.md` | 01~14 | 모든 실험의 SSOT 규칙 명세 |

## 전제 조건

- **NestJS 11** + TypeScript (strict). 본 starter 의 hook/스크립트는 NestJS 11 패턴 가정.
- **Node 20+**, npm.
- **Docker** (testcontainers / Postgres service 컨테이너). `pr:gate:full` 사용 시 필수.
- **ESLint v9**. 기존 `.eslintrc.*` 가 있다면 flat config 로 마이그레이션 필요.
- **TypeORM** (전제 — 일부 hook 의 정규식이 TypeORM 패턴 가정). Prisma 라면 `guard-always-layer.mjs` 의 B6 패턴 + `detect-multi-write.sh` 패턴 수정 필요.

## 이식 절차

### 1. 자산 복사

대상 NestJS 프로젝트 루트에서:

```bash
# starter 위치를 환경변수로
STARTER=/path/to/backend-quality-lab/starter

# 핵심 자산 복사 (덮어쓰기 주의)
cp -r "$STARTER/.claude" .
cp -r "$STARTER/scripts" .         # 기존 scripts/ 와 머지 필요 시 신중히
cp -r "$STARTER/.github" .
cp -r "$STARTER/rules" .
cp "$STARTER/eslint.config.mjs" .

# 자동 검증 (NestJS 형상 확인)
bash scripts/transplant-check.sh
```

또는 한 줄로:

```bash
bash "$STARTER/../scripts/transplant.sh" "$STARTER" "$(pwd)"
```

### 2. `package.json` 머지

다음 항목을 대상 `package.json` 의 `scripts` 에 추가:

```json
{
  "scripts": {
    "lint": "eslint \"{src,apps,libs,test}/**/*.ts\" --fix",
    "typecheck": "tsc --noEmit",
    "security:check": "bash scripts/security-check.sh",
    "detect:multi-write": "bash scripts/detect-multi-write.sh",
    "openapi:generate": "ts-node -r tsconfig-paths/register scripts/generate-openapi.ts",
    "openapi:check": "bash scripts/check-openapi-drift.sh",
    "risk:suggest": "node scripts/suggest-risk-label.mjs",
    "risk:gate": "node scripts/run-risk-gate.mjs",
    "pr:gate": "npm run lint && npm run typecheck && npm run security:check && npm run test && npm run detect:multi-write && npm run openapi:check",
    "pr:gate:full": "npm run pr:gate && npm run test:e2e && npm run test:property && npm run migration:dry",
    "hooks:install": "bash scripts/install-hooks.sh",
    "test:property": "jest --testPathPattern=\\.property\\.spec",
    "migration:dry": "npm run typeorm -- migration:run --fake"
  }
}
```

devDependencies 에 다음이 없으면 추가:

```bash
npm i -D \
  eslint @eslint/js @typescript-eslint/eslint-plugin @typescript-eslint/parser \
  fast-check \
  @testcontainers/postgresql testcontainers \
  @pact-foundation/pact \
  ts-node typescript
```

### 3. git hooks 설치

```bash
git init -b main      # 신규 프로젝트라면
npm run hooks:install # .git/hooks/pre-push 설치
```

### 4. 첫 게이트 실행

```bash
npm run pr:gate
```

목표 시간: ≤ 15초. 실패 단계가 있다면 그 단계의 의존(예: `security:check` 는 `helmet`/`ThrottlerModule`/`JwtAuthGuard` 가 코드에 있어야 통과) 부터 채운다.

## 도메인별 적응 포인트

이식 후 손볼 자리:

| 파일 | 무엇을 바꾸나 |
|---|---|
| `scripts/security-check.sh` | grep 패턴이 `JwtAuthGuard`·`ThrottlerModule`·`helmet` 가정. 다른 가드/레이트리미터 사용 시 수정 |
| `scripts/detect-multi-write.sh` | TypeORM `.save()/.insert()/.update()/.delete()` 가정. Prisma → `prisma.x.create()` 등으로 |
| `scripts/suggest-risk-label.mjs` | 트랜잭션 패턴 정규식, controller 데코레이터 매칭 — 도메인에 맞게 |
| `.claude/hooks/guard-always-layer.mjs` | B1~B6 정규식. 추가 규칙(B7+) 이 있으면 여기에 |
| `.github/workflows/pr-gate.yml` | Postgres service 컨테이너 환경변수 — 대상 앱의 DB 설정에 맞게 |
| `rules/12-shift-left-design-review.md` | 6축은 그대로, 도메인 특화 축(예: 결제 SLA, 다국어) 추가 가능 |

## 점검표

새 프로젝트 이식 후:

- [ ] `npm run pr:gate` ≤ 15초 통과
- [ ] `npm run hooks:install` → `.git/hooks/pre-push` 존재
- [ ] `npm run risk:suggest` 가 임의 변경에 대해 라벨 추천 출력
- [ ] Claude Code 세션에서 `Write` 시 guard-always-layer hook 동작 (B1~B6 위반 시 차단)
- [ ] Claude Code 턴 종료 시 auto-review hook 이 변경분에 대해 안내 메시지 출력
- [ ] 첫 push 시 GitHub Actions `pr-gate` 워크플로우 트리거

## 한계

- TypeORM 가정 — Prisma 환경에선 `detect-multi-write.sh` / `guard-always-layer.mjs` 의 `synchronize: true` 패턴 등을 Prisma 패턴으로 번역해야.
- testcontainers 의존 — Docker 없는 CI/dev 환경에선 `pr:gate:full` 불가. fast subset 만 사용.
- ESLint v9 flat config 강제 — v8 `.eslintrc.*` 사용 중인 프로젝트는 마이그레이션 비용 발생.
- 본 starter 자체엔 `src/` / `package.json` / NestJS 앱 구현체 없음 — `nest new` 가 선행돼야.
