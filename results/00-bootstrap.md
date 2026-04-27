# 00. Bootstrap — 랩 초기 설정

**일자**: 2026-04-23
**세션 목적**: `ai-quality-lab` (프론트) 의 백엔드 버전으로 `backend-quality-lab/` 랩 신규 개시.

---

## 왜 이 랩을 만들었나

프론트랩 `ai-quality-lab/` 은 "품질은 시간이 아닌 시스템의 문제" 를 실험 01~20 으로 증명했다.
그 결론이 백엔드에도 통하는지 검증할 자매편이 필요했다. 백엔드는 프론트와 달리 버그의

- **비가역성** (롤백해도 DB 행은 남음)
- **지연 발견** (심은 버그가 몇 달 후 발견)
- **파급 효과** (MSA 에서 전파)

때문에 "AI 가 빨리 만들수록 검증 비용이 상수로 남는다" 는 문제를 별도 축으로 다뤄야 한다.

출처 문서: `~/Downloads/backend-ai-offset.md` → 본 랩 `AI_QUALITY_BASELINE.md` 로 보존.

---

## 이번 세션에서 만든 것

| 파일 | 목적 |
|---|---|
| `README.md` | 문제의식·3 전략·15개 실험 로드맵·계층별 방어 지도 |
| `CLAUDE.md` | AI 지시서 + 세션 시작 가이드 + 항상 계층 B1~B6 |
| `AGENTS.md` | NestJS 11 최신 버전 경고 |
| `AI_QUALITY_BASELINE.md` | 레퍼런스 원문 (AI 가 상쇄하는 백엔드 속도 비용) |
| `rules/01-type-safety.md` | DTO/Entity/Response 3 계층 |
| `rules/02-error-handling.md` | ExceptionFilter + 표준 에러 포맷 |
| `rules/03-security.md` | SQL injection · 시크릿 · 가드 · synchronize 금지 |
| `rules/04-tests.md` | 단위/통합(testcontainers)/계약/property |
| `rules/ROADMAP.md` | Phase A~D 전체 15개 실험 계획 |
| `results/00-bootstrap.md` | 이 문서 |

또한 `../CLAUDE.md` (labs 루트) 의 프로젝트 인덱스에 `backend-quality-lab/` 등록.

---

## 프론트랩에서 가져온 것 vs 새로 쌓은 것

### 가져옴
- 실험 구조 (`rules/0N-*.md` → `results/0N-*.md` 번호제)
- `CLAUDE.md` 의 "항상 계층 / 추가 가이드" 이중 구조
- Hard 차단 (hook) vs Soft 유도 (가이드) 경계 개념
- 계층별 자동 방어 다이어그램 포맷

### 새로 쌓음 (백엔드 고유)
- **B1~B6** 항상 계층 규칙 재정의 — `any` · 원시 SQL · 시크릿 · `process.env` 직참조 · `@Body` DTO 누락 · `synchronize:true`
- **3 계층 타입 SSOT** — DTO / Entity / Response 분리를 실험 01 축으로
- **testcontainers 의무화** — 인메모리 sqlite 로 Postgres 흉내 금지 (방언 차이 거짓 통과 방지)
- **위험도 기반 게이트** (전략 2, 실험 11) — PR 라벨로 검증 강도 계층화
- **Shift-Left 설계 리뷰** (전략 3, 실험 12) — 기획서 단계 AI 투입
- **Contract / Property-based 테스트** (실험 09·10) — 비가역성 대응

---

## 의도적으로 안 한 것

- `nest new` 실행 — 실험 01 시작 시점에 사용자 확인 받고 진행
- `.claude/hooks/` 생성 — 실험 03 에서 `guard-always-layer.mjs` 번역 이식과 함께 도입
- `.githooks/` / CI workflow — 실험 14 (PR 게이트 통합) 범위
- `package.json` · lock 파일 — 앱 스캐폴드와 동시에 생성

이 랩은 **앱이 없는 상태에서 먼저 규칙·로드맵부터 합의** 하고 출발하는 순서를 택했다.
프론트랩은 앱과 규칙이 동시에 자라며 뒤섞였지만, 백엔드는 "검증 설계가 앞서야 한다" 는 레퍼런스 전략 3 (Shift Left) 에 맞춰 이 순서가 맞다고 판단.

---

## 다음 세션 첫 질문 후보

사용자에게 다음 중 무엇부터 할지 물어볼 것:

- **A. 실험 01 착수** — `nest new backend-quality-lab-app` (또는 기존 디렉토리에 스캐폴드) → DTO + ValidationPipe + 01 체크리스트
- **B. `.claude/` 인프라 이식 먼저** — 프론트랩의 SSOT·hook 을 B1~B6 로 번역. 앱 없어도 hook 단위 테스트 가능
- **C. 실험 12 (Shift-Left) 먼저** — 앱 설계 자체를 AI 리뷰에 태우고 시작
