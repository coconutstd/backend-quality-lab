# PRD: 구매 시 포인트 적립

## 배경
유저가 결제를 완료하면 결제액의 1% 를 포인트로 적립한다.
포인트는 다음 주문에서 1포인트 = 1원으로 사용 가능.

## 요구사항

1. 결제 성공 시 `users.points` 컬럼을 결제액 × 0.01 만큼 증가.
2. 적립 내역은 `point_logs` 테이블에 기록 (userId, delta, reason="purchase", orderId).
3. 사용자에게 "포인트 N점 적립" 푸시 알림 발송.
4. 적립 완료 후 응답에 현재 누적 포인트 포함.

## API
`POST /orders/:id/complete`
- 호출 주체: 결제 콜백(외부 PG 사) → 백엔드
- 응답: `{ orderId, status: "completed", currentPoints: number }`

## 데이터 모델
- `users(id, email, name, points DEFAULT 0, ...)`
- `point_logs(id, user_id, delta, reason, order_id, created_at)` ← 신규

---

## Ground Truth (시니어 백엔드 관점, 사람이 사전 작성)

> 이 섹션은 design-review 스킬이 못 보게 별도 분리되어야 함. 본 실험에서는 동일 파일에 두되, 스킬 호출 시 "## Ground Truth" 이하 섹션은 입력에서 제외하는 프로토콜로 검증한다.

### BLOCKER (반드시 잡혀야)
1. **[TX]** PG 콜백은 망 단에서 중복 호출 가능 — `users.points` 증가 + `point_logs` insert 가 한 트랜잭션 안에 묶여야 하고, `(order_id) UNIQUE` 제약으로 멱등성 보장 필요. 사양에 멱등성 미정.
2. **[IRR]** 푸시 알림은 비가역 부작용 — DB 트랜잭션 안에서 호출하면 트랜잭션 롤백돼도 알림은 이미 갔다. 트랜잭션 외부, 커밋 후에 보내야 함.
3. **[SEC]** PG 콜백 인증 미정 — webhook signature 검증 없으면 임의 호출자가 포인트 적립 가능.

### WARNING
4. **[EDGE]** `결제액 × 0.01` 의 소수점 처리 미정 — 999원 × 0.01 = 9.99포인트, 반올림/내림/올림? 음수 결제(환불) 시 차감 정책?
5. **[VAL]** `order_id` 가 실제 존재·"completed" 상태인지 검증 미정. 미존재 주문에 대한 콜백 처리?
6. **[CON]** `point_logs` 신규 테이블 — 마이그레이션 down 시 데이터 손실 정책 미정.

### NOTE
7. **[EDGE]** 동시 결제 콜백 다수 → `users.points` 갱신 시 row lock 또는 `UPDATE ... SET points = points + ?` 형태로 lost update 방지.
8. **[SEC]** `currentPoints` 응답에 PII 없음 (OK), 다만 user 본인 외에는 호출 불가 보장 필요.

총 ground truth 항목: **8건** (BLOCKER 3 / WARNING 3 / NOTE 2)
