# 실험 15: Starter 번들 결과

## 개요

실험 01~14 의 산출물을 다른 NestJS 프로젝트로 한 번에 이식 가능한 `starter/` 디렉토리로 묶었다.
자동 이식 스크립트(`transplant.sh`)와 NestJS 형상 검증기(`transplant-check.sh`) 추가.

이로써 백엔드 품질 자동화 인프라가 **재현 가능한 패키지** 가 됨.

## 산출물

```
starter/
├── .claude/
│   ├── hooks/
│   │   ├── auto-review.mjs         (실험 13)
│   │   └── guard-always-layer.mjs  (실험 03)
│   ├── settings.json
│   └── skills/design-review/SKILL.md  (실험 12)
├── .github/workflows/pr-gate.yml   (실험 14)
├── rules/                          (01~14 SSOT, 16개 파일)
├── scripts/
│   ├── check-openapi-drift.sh      (실험 05)
│   ├── detect-multi-write.sh       (실험 07)
│   ├── generate-openapi.ts         (실험 05)
│   ├── git-hooks/pre-push          (실험 14)
│   ├── install-hooks.sh            (실험 14)
│   ├── run-risk-gate.mjs           (실험 11)
│   ├── security-check.sh           (실험 03)
│   └── suggest-risk-label.mjs      (실험 11)
├── eslint.config.mjs               (실험 14)
└── STARTER.md
```

이식 도구 (랩 루트):
- `scripts/transplant.sh [--dry-run] <target> [<starter>]`
- `scripts/transplant-check.sh <target>`

## 검증 결과

가짜 NestJS 형상 디렉토리 (mkdir + minimal package.json/tsconfig/src) 에 부어 7개 시나리오 검증.

| # | 시나리오 | 결과 |
|---|---|---|
| T1 | `transplant-check` on 불완전 형상 (no `src/`) | exit 1, 누락 명시 ✓ |
| T2 | `transplant-check` on 최소 NestJS 형상 | exit 0 ✓ |
| T3 | `transplant --dry-run` | 실변경 없이 행동만 출력 ✓ |
| T4 | `transplant` 실 복사 | 5개 자산 디렉토리 모두 복사 ✓ |
| T5 | 복사된 파일 트리 확인 | `.claude/`·`scripts/`·`rules/`·`.github/`·`eslint.config.mjs` 정상 ✓ |
| T6 | 복사된 `auto-review.mjs` 직접 호출 (no-git target) | graceful passthrough exit 0 ✓ |
| T7 | `install-hooks.sh` 호출 (git 미초기화) | 안전 거절 + 안내 ✓ |

부수 검증:
- `design-review` 스킬을 starter 에 포함 → 호스트 Claude Code 세션의 available skills 에 노출됨 (slash 호출 가능). 실험 12 slash 등록 메커니즘 재확인.

## 체크리스트 결과

| 항목 | 결과 |
|---|---|
| `starter/` 자기-완결 (외부 절대경로 의존 없음) | PASS |
| `transplant-check.sh` 가 부족 형상 즉시 차단 | PASS |
| `transplant.sh --dry-run` 무변경 | PASS |
| 이식 후 hook no-git graceful passthrough | PASS |
| `install-hooks.sh` git 미초기화 거절 | PASS |
| `STARTER.md` 도메인 적응 포인트 명시 | PASS (TypeORM→Prisma·custom guard 등) |

## 백엔드 vs 프론트랩 starter 비교

| 측면 | 프론트랩 starter | 백엔드랩 starter |
|---|---|---|
| 핵심 자산 | hooks (auto-simplify, audit-components) + skills + workflow | hooks (auto-review, guard-always-layer) + skill (design-review) + scripts (security/multi-write/openapi/risk:*) + workflow |
| 검증 게이트 | `pr:gate` (lint+typecheck+test+audit+rules+guard) | `pr:gate` (lint+typecheck+security+test+multi-write+openapi) + `pr:gate:full` (+ e2e/property/migration:dry) |
| 인프라 의존 | (라이트) | testcontainers/Postgres (heavy 단계) |
| 도메인 적응 | TSX/CSS 패턴 | TypeORM 패턴, Prisma 적응 가이드 |

## 최종 한계 정리

- **package.json 머지 자동화 미구현** — 충돌 위험으로 의도적 수동. STARTER.md 의 블록을 복붙.
- **TypeORM 가정** — Prisma/Drizzle 사용 환경엔 일부 정규식 패턴 손봐야.
- **GitHub Actions 실 green 미측정** — 실 push 가 발생해야 측정 가능. starter 이식 받은 다른 프로젝트가 첫 PR 을 올리면 검증.
- **테스트 케이스가 합성** — 실제 운영 NestJS 프로젝트(다른 도메인) 1개 이상에 부어 보는 것이 다음 단계.

## 다음 액션

ROADMAP 의 15개 실험 모두 완료. Phase D 후보(이벤트 스키마 레지스트리·성능 게이트·의존성 취약점·Runbook 자동 생성) 또는 후속 실험 가능:

- **실 이식 사례 1개** — 다른 NestJS 프로젝트(예: `media-storage-api/`) 에 starter 부어 실 환경 검증.
- **starter 자체 회귀 테스트** — `starter/` 의 변경이 transplant 계약을 깨지 않는지 합성 fixture 로 자동 검증.
- **Prisma 변형 starter** — `starter-prisma/` 분기로 ORM 다양성 대응.
