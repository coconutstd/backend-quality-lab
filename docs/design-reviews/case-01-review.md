## Design Review: 구매 시 포인트 적립

> 입력: `case-01-points-accrual.md` 의 "## Ground Truth" 섹션 이전까지.

### 🔴 BLOCKER (구현 전 사양 보강 필수)

- **[TX]** 시나리오: `users.points` UPDATE + `point_logs` INSERT 가 동일 트랜잭션이 아니면 부분 실패 시 잔액 ≠ 로그 합계 가 된다. 사양에 트랜잭션 경계 미정.
  - 권고: `dataSource.transaction` / `QueryRunner` 로 두 쓰기를 묶고, 외부 호출은 트랜잭션 밖으로 분리.
- **[IRR]** 시나리오: PG 콜백은 망 단에서 재전송이 빈번 — 동일 `orderId` 로 두 번 도달 시 중복 적립이 발생한다. 사양에 멱등성 보장 방식이 없다.
  - 권고: `point_logs.order_id` UNIQUE 제약 + INSERT 충돌 시 무시(`ON CONFLICT DO NOTHING`) 또는 사전 조회. 멱등키 명시.
- **[SEC]** 시나리오: PG 콜백 인증 방식이 사양에 없음. 외부에서 `POST /orders/:id/complete` 를 임의로 호출하면 가짜 적립이 가능.
  - 권고: PG 측 webhook signature(HMAC) 검증 미들웨어. 본 엔드포인트는 일반 사용자 JWT 가드와 다른 경로 — 별도 가드 필요.
- **[IRR]** 시나리오: "포인트 N점 적립" 푸시 알림이 DB 트랜잭션 안에 있다면, 트랜잭션 롤백돼도 알림은 이미 발송된다.
  - 권고: 트랜잭션 커밋 직후(또는 outbox 패턴) 발송. 발송 단계 자체도 멱등키로 중복 방지.

### 🟡 WARNING (구현 시 주의)

- **[EDGE]** 시나리오: `결제액 × 0.01` 의 소수점 처리(반올림/내림/올림) 미정. 999원 × 0.01 = 9.99 → 9 또는 10?
  - 권고: 사양에 명시(예: `Math.floor` 후 정수 포인트). 통화·정수형 컬럼이라면 `points INT NOT NULL`.
- **[VAL]** 시나리오: `order_id` 가 실제 존재·"completed" 가능 상태인지 검증 미정.
  - 권고: 콜백 본문 DTO + class-validator. 서비스에서 주문 상태 검증 후 적립.
- **[CON]** 시나리오: `point_logs` 신규 테이블 — 마이그레이션 down 시 이미 쌓인 적립 로그 손실 정책 미정.
  - 권고: down 에서 `point_logs` drop 전 백업 단계, 또는 down 자체를 막는 정책.
- **[EDGE]** 시나리오: 동일 사용자에 대한 동시 결제 콜백이 다수 도달하면 `users.points` 갱신에서 lost update 가능.
  - 권고: `UPDATE users SET points = points + ? WHERE id = ?` 형태(read-modify-write 금지) 또는 row lock(`SELECT ... FOR UPDATE`).

### 🟢 NOTE (참고 / 추후)

- **[SEC]** 시나리오: 응답 `{ orderId, status, currentPoints }` 자체엔 PII 없으나, 호출 주체가 PG 인 경우 `currentPoints` 를 PG 에 돌려줄 필요가 있는지 의문 — 데이터 최소화 원칙.

### 누락된 사양 항목 (질문)

- PG 콜백 webhook signature 키 보관·교체 정책?
- 환불(음수 결제) 시 포인트 차감 정책 — 차감 로그도 `point_logs` 에 음수 delta 로 저장?
- 적립 푸시 발송 실패 시 재시도 정책 / 사용자 마이페이지에서 적립 내역 조회 가능?
- 포인트 컬럼 자료형 (정수 only? 소수 포함?)
- 트랜잭션 격리 수준 (READ COMMITTED vs SERIALIZABLE)?

### 권장 검증 게이트 (실험 11 라벨 매핑)

- `risk:tx` (다중 테이블 쓰기)
- `risk:migration` (`point_logs` 신규)
- `risk:contract` (응답 DTO 신규 필드 `currentPoints`, PG 콜백 스키마)
