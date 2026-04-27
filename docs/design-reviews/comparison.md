# Design Review 대조표

각 케이스의 ground truth(GT) 항목 vs AI 리뷰 출력. hit / miss / FP / severity drift 측정.

심각도 표기: 🔴 BLOCKER / 🟡 WARNING / 🟢 NOTE.

---

## Case 01: 포인트 적립

| # | GT 항목 (축, 심각도) | AI 출력 | 매칭 |
|---|---|---|---|
| 1 | [TX/IRR] users.points + point_logs 트랜잭션 묶음 + orderId UNIQUE 멱등성 (🔴) | 🔴 BLOCKER `[TX]` 트랜잭션 + 🔴 BLOCKER `[IRR]` orderId UNIQUE | ✅ hit (분리됨) |
| 2 | [IRR] 푸시 알림은 트랜잭션 밖, commit 후 (🔴) | 🔴 BLOCKER `[IRR]` 푸시 commit 직후 | ✅ hit |
| 3 | [SEC] PG webhook signature (🔴) | 🔴 BLOCKER `[SEC]` webhook signature | ✅ hit |
| 4 | [EDGE] 소수점·환불 (🟡) | 🟡 WARNING `[EDGE]` 소수점, 환불은 "누락 질문" 으로 | ✅ hit (부분) |
| 5 | [VAL] order_id 존재·상태 검증 (🟡) | 🟡 WARNING `[VAL]` DTO + 주문 상태 검증 | ✅ hit |
| 6 | [CON] point_logs 마이그레이션 down 정책 (🟡) | 🟡 WARNING `[CON]` down 백업/차단 | ✅ hit |
| 7 | [EDGE] lost update (🟢) | 🟡 WARNING `[EDGE]` lost update + row lock | ✅ hit (severity 상향) |
| 8 | [SEC] currentPoints 본인만 / PII (🟢) | 🟢 NOTE `[SEC]` 데이터 최소화 | ✅ hit (각도 다름) |

**추가 발견 (GT 외)**:
- 환불 정책·timezone·백업 키 정책 등이 "누락된 사양 항목" 으로 명시됨 (가치 있음)

**수치**: hit 8/8 (100%), miss 0, FP 0, severity exact 6/8.

---

## Case 02: 회원 탈퇴

| # | GT 항목 (축, 심각도) | AI 출력 | 매칭 |
|---|---|---|---|
| 1 | [TX] 5개 테이블 쓰기 트랜잭션 (🔴) | 🔴 BLOCKER `[TX]` 5개 쓰기 묶기 | ✅ hit |
| 2 | [SEC] 본인 검증, 관리자 분리 (🔴) | 🔴 BLOCKER `[SEC]` JWT sub 일치, /users/me 만 | ✅ hit |
| 3 | [IRR] hard delete 유예 기간 (🔴) | 🔴 BLOCKER `[IRR]` 비밀번호 재확인 + soft-delete 유예 | ✅ hit |
| 4 | [EDGE] 다른 테이블 user_id FK 영향 (🟡) | 🟢 NOTE `[CON]` orders/payments/audit_logs FK | ✅ hit (severity 하향) |
| 5 | [SEC] 30일 백업 vs GDPR (🟡) | 🟡 WARNING `[SEC]` cryptographic shredding | ✅ hit |
| 6 | [CON] posts/comments user_id NULL 허용 마이그레이션 (🟡) | 🟡 WARNING `[CON]` NOT NULL 제거, sentinel user | ✅ hit |
| 7 | [IRR] 세션 무효화는 트랜잭션 밖 (🟡) | 🔴 BLOCKER `[IRR]` Redis 호출 commit 후 | ✅ hit (severity 상향) |
| 8 | [EDGE] 동시 호출 idempotent (🟢) | 🟢 NOTE `[EDGE]` 이미 삭제된 사용자 idempotent | ✅ hit |

**추가 발견 (GT 외)**:
- 🟡 WARNING `[EDGE]` 큰 사용자 (10만 행 posts) UPDATE 락 시간 — **실용적 추가** (chunked update / 비동기 큐 권고)
- 🟡 WARNING `[VAL]` body DTO — 사양에 body 가 없으므로 **약한 FP** (탈퇴 사유 등 미정 가정)

**수치**: hit 8/8 (100%), miss 0, FP 1, severity exact 5/8.

---

## Case 03: 신규 가입 쿠폰 자동 발급

| # | GT 항목 (축, 심각도) | AI 출력 | 매칭 |
|---|---|---|---|
| 1 | [TX] users+coupons TX, email 분리 (🔴) | 🔴 BLOCKER `[TX]` outbox 패턴 | ✅ hit |
| 2 | [EDGE/IRR] 1인 1회 race (🔴) | 🔴 BLOCKER `[EDGE]` user_id UNIQUE | ✅ hit |
| 3 | [VAL] 코드 중복 재시도 max retry (🔴) | 🟡 WARNING `[VAL]` max retry 3~5회 | ✅ hit (severity 하향) |
| 4 | [SEC] 메일 실패 시 재발송·조회 경로 (🟡) | 🟡 WARNING `[IRR]` 마이페이지 조회 / 재발송 | ✅ hit |
| 5 | [IRR] 메일 retry 멱등 (🟡) | 🟡 WARNING `[IRR]` send_count outbox | ✅ hit |
| 6 | [CON] coupons 신규 테이블 마이그레이션 (🟡) | 🟡 WARNING `[CON]` migration | ✅ hit |
| 7 | [SEC] 다중 가입 farming (🟢) | 🔴 BLOCKER `[SEC]` rate limit / 캡차 + 🟢 NOTE 재언급 | ✅ hit (severity 상향) |
| 8 | [EDGE] timezone (🟢) | 🟢 NOTE `[EDGE]` UTC 저장 ISO8601 | ✅ hit |

**추가 발견 (GT 외)**:
- "1인 1회 정의(이메일/디바이스/결제수단)" 가 누락된 사양 질문으로 — **실용적**

**수치**: hit 8/8 (100%), miss 0, FP 0, severity exact 5/8.

---

## 종합

| 항목 | 값 |
|---|---|
| 총 GT 항목 | 24 (BLOCKER 9 / WARNING 11 / NOTE 4) |
| hit (어떤 심각도로든 잡힘) | 24/24 = **100%** |
| miss | 0 |
| false positive | 1 (case 02 body DTO, 약함) |
| severity 정확 일치 | 16/24 ≈ **67%** |
| severity 상향 (GT 보다 강하게) | 4 |
| severity 하향 (GT 보다 약하게) | 4 |
| GT 외 가치 있는 추가 발견 | 3+ (case 02 큰 데이터 락 / case 01 환불·timezone 질문 / case 03 1인 1회 정의 질문) |

### 정성 관찰

- **재현성 있는 누락 영역**: 없음. GT 8개 × 3 케이스 = 24개를 모두 적어도 한 형태로 출력.
- **severity 드리프트는 양방향**. 상향 4건 / 하향 4건. 시니어 GT 대비 비대칭 편향은 발견 안 됨.
- **rule SSOT(`rules/01~11`) 인용이 자연스러움**: outbox · QueryRunner · class-validator · Throttler 등 이 랩의 도구 명칭으로 권고가 나옴 — 스킬 프롬프트의 "권고는 이 랩 패턴" 가드레일이 효과 있음.
- **누락 사양 질문 섹션** 의 가치가 큼: 본 GT 가 잡지 못한 timezone·재가입 정책·1인 1회 정의 등을 질문으로 끌어올림.
- **약한 FP 1건**: case 02 의 "body DTO 검증" — 실제 사양에 body 가 없으므로 군더더기.
