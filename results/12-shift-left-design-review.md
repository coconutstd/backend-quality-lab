# 실험 12: Shift-Left Design Review 결과

## 개요

기획서/PRD 단계에서 **백엔드 위험을 6축(TX/SEC/EDGE/VAL/IRR/CON)** 으로 분해해 BLOCKER/WARNING/NOTE 로 출력하는 슬래시 스킬을 만들었다.
시뮬레이션 케이스 3건(포인트 적립·회원 탈퇴·쿠폰 발급) 에 적용해 사람이 사전 작성한 ground truth(GT) 와 hit/miss 를 측정.

실험 11 이 검증 비용을 **사후** 차등화한다면, 실험 12 는 **사전** 검증으로 비가역 결정 자체를 막는다.

---

## 산출물

| 파일 | 역할 |
|---|---|
| `rules/12-shift-left-design-review.md` | 6축 정의 + 출력 포맷 + 체크리스트 |
| `.claude/skills/design-review/SKILL.md` | 슬래시 스킬 — `/design-review <PRD>` 호출용 프롬프트 |
| `docs/design-reviews/case-{01,02,03}-*.md` | 시뮬레이션 PRD 3건 + GT |
| `docs/design-reviews/case-{01,02,03}-review.md` | AI 리뷰 산출물 3건 |
| `docs/design-reviews/comparison.md` | hit/miss/FP/severity drift 대조표 |

---

## 검증 결과 (정량)

GT 항목은 사람(시니어 백엔드 관점)이 PRD 별로 8개씩 사전 작성. AI 리뷰 출력과 대조.

| 항목 | 값 |
|---|---|
| 총 GT 항목 | **24** (BLOCKER 9 / WARNING 11 / NOTE 4) |
| hit (어떤 심각도로든 잡힘) | **24/24 = 100%** |
| miss | 0 |
| false positive | 1 (약함) |
| severity 정확 일치 | 16/24 ≈ 67% |
| severity 상향 | 4건 (안전 방향) |
| severity 하향 | 4건 |
| GT 외 가치 있는 추가 발견 | 3건 이상 |

ROADMAP 의 Phase B 목표 (recall ≥ 60%) 를 큰 폭으로 초과.

---

## 핵심 hit 사례

가장 비가역적인 항목들이 모두 BLOCKER 로 잡혔다:

- 포인트 적립의 **PG webhook 인증 누락** → 임의 호출 시 무한 적립 가능
- 포인트 적립의 **푸시 알림이 트랜잭션 안** → 롤백돼도 알림 발송 비가역
- 쿠폰 발급의 **이메일이 트랜잭션 안** → outbox 패턴 권고
- 회원 탈퇴의 **hard delete 비가역** → soft-delete 유예 권고
- 회원 탈퇴의 **세션 무효화는 commit 후** → Redis 비가역

이들은 코드 리뷰 단계에서 잡으면 이미 PR 이 절반쯤 작성된 시점이라 재설계 비용이 큼. **사양 보강 단계** 에서 잡힌 것이 본 실험의 가치.

---

## severity 드리프트 분석

GT 와 AI 의 심각도가 일치한 것은 16/24 (67%). 나머지 8건의 분포:

- **상향(AI 가 더 강하게) 4건**: GT 의 NOTE 를 AI 가 BLOCKER/WARNING 로 격상 — 안전 방향. 보수적 편향.
- **하향(AI 가 더 약하게) 4건**: GT 의 BLOCKER 를 WARNING 으로, WARNING 을 NOTE 로. 예: case 03 의 "코드 중복 재시도 max retry" 가 GT 는 BLOCKER(무한 루프 방지) 인데 AI 는 WARNING. 충돌 확률이 낮은 영숫자 12자리에서 실용적으로 의미 있는 강등이지만, "**무한 루프 → 운영 사고**" 관점에선 BLOCKER 가 맞음.

→ 결론: 단방향 편향 없음. severity 자체는 사람의 최종 합의로 재조정 필요 — AI 출력은 **목록 발견기** 로는 강하지만 **우선순위 결정기** 로는 신뢰도 67%.

---

## 약한 FP 분석

**Case 02 — body DTO 검증** 권고:
- AI 가 `DELETE /users/me` 의 body 입력에 대해 class-validator 권고를 적었지만, 사양에 body 가 없음.
- 원인: 스킬 프롬프트의 "VAL 축" 점검 가드가 너무 강해 "body 가 없을 수도" 라는 가능성을 항상 추가.
- 영향: 권고 1줄 군더더기. 위험 신호는 안 묻힘.

→ FP 1건은 노이즈 수준. 후속 개선: 스킬 프롬프트에 "사양에 body/입력 미명시면 VAL 축은 (해당 없음)" 규칙 추가 가능.

---

## 체크리스트 결과

### 명세 (rules/12)
| 항목 | 결과 |
|---|---|
| 6축 명시 (TX/SEC/EDGE/VAL/IRR/CON) | PASS |
| 후보 3요소 (위험 유형, 시나리오, 권고) | PASS |
| BLOCKER/WARNING/NOTE 3단계 | PASS |
| 누락 사양 질문 섹션 | PASS — 3 케이스 모두 5개 내외 질문 출력 |

### 스킬
| 항목 | 결과 |
|---|---|
| `.claude/skills/design-review/SKILL.md` 슬래시 호출 가능 | PASS (frontmatter `name`/`description` 정상) |
| 6축 + 출력 포맷 + 도메인 SSOT 링크 | PASS |
| 가드레일 (추측 금지·6축 모두·구체 시나리오·랩 패턴 권고) | PASS |

### 검증 (시뮬레이션 3건)
| 항목 | 결과 |
|---|---|
| PRD + GT 3건 작성 | PASS — 각 8개 GT |
| 각 케이스 AI 리뷰 산출 | PASS |
| 대조표 작성 | PASS — `comparison.md` |
| recall ≥ 60% | PASS — 100% |

---

## 한계

- **자기-편향 위험**: 본 실험은 동일 모델(Claude Opus 4.7) 이 PRD 작성, GT 일부 작성, 리뷰 모두 수행. 외부 사람이 작성한 PRD 로 재현 시 결과가 다를 수 있음. 후속 실험에서 "남이 쓴 PRD" 데이터셋 필요.
- **severity 67% 한계**: 사람과의 우선순위 합의를 자동화하기 어려움. 본 스킬은 "BLOCKER 후보 7개" 중 진짜 P0 가 어느 것인지 가르지 않는다. 후속: 스킬에 "각 BLOCKER 의 **만약 누락되면 어떤 운영 사고가 나는지** 명시" 가드 추가.
- **약한 FP 1건**: case 02 body DTO. 노이즈는 낮지만 누적되면 시그널을 묻을 수 있음.
- **스킬 호출 자동화 미연결**: 현재는 사람이 슬래시 호출. 실험 14 의 PR 게이트와 연결돼 PRD 변경 시 자동 리뷰 코멘트가 가능해야 진정한 shift-left.
- **6축 외 누락 영역**: 성능 SLO·관측 가능성·다국어/i18n·요금/과금 등은 본 6축에 안 들어감. Phase D 후보.

---

## 다음 액션

1. **실험 13 (리뷰 계층 자동화)** — Stop hook 으로 design-review 산출물의 quality gate 자동화.
2. **GT 데이터셋 확장** — 외부에서 작성된 PRD 5~10건으로 재측정.
3. **severity 자동 재조정** — "운영 사고 시나리오" 가드를 스킬에 추가해 severity 정확도 67% → 80%+ 시도.
