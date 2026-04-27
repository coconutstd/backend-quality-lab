## Design Review: 신규 가입 쿠폰 자동 발급

> 입력: `case-03-coupon-issue.md` 의 "## Ground Truth" 섹션 이전까지.

### 🔴 BLOCKER (구현 전 사양 보강 필수)

- **[TX]** 시나리오: `users` insert + `coupons` insert + 환영 이메일 발송이 사양에 한 흐름으로 묶여 있음. 이메일은 비가역인데 트랜잭션 안에 있으면 롤백돼도 메일은 이미 발송, 트랜잭션 밖에 있으면 user/coupon 만 만들어지고 메일 누락 가능.
  - 권고: `dataSource.transaction` 으로 users + coupons 만 묶고, 커밋 후 outbox 이벤트로 메일 발송.
- **[EDGE]** 시나리오: "1인 1회" 보장 방식이 사양에 없음. 동일 사용자에 대해 회원가입 race 또는 어떤 방식으로 인입되는 중복 호출 시 두 행 발급 가능.
  - 권고: `coupons.user_id` UNIQUE 제약 + INSERT 충돌 시 무시. 사양 의도가 "user.id 자체가 PK 라 가입 자체가 1회" 라면 그 가정을 명시.
- **[SEC]** 시나리오: `POST /auth/signup` 의 인증 미정 — rate limit 없으면 동일 IP/디바이스로 무한 가입해 쿠폰 farming 가능.
  - 권고: ThrottlerModule 으로 IP 기반 rate limit, 이메일 unique 외에 디바이스 fingerprint·캡차 검토.

### 🟡 WARNING (구현 시 주의)

- **[VAL]** 시나리오: 쿠폰 코드 12자리 영숫자 중복 시 재시도 로직 — 무한 루프 방지 max retry 미정.
  - 권고: max retry 3~5회 + 그 이상 충돌 시 알람. 62^12 충돌 확률은 낮지만 영구 실패 케이스 처리 명시.
- **[IRR]** 시나리오: 이메일 발송 실패 시 사용자는 쿠폰 코드를 못 받음. 트랜잭션은 이미 커밋된 상태라 사용자 입장에서 "쿠폰 받았다는데 코드 없음" 상황.
  - 권고: 마이페이지 / 별도 API 로 본인 쿠폰 조회 가능해야 함. 이메일 재발송 경로.
- **[IRR]** 시나리오: 이메일 재시도 시 동일 쿠폰 코드 중복 발송 — 사용자 혼란.
  - 권고: 발송 로그(`email_logs`) 또는 outbox 의 send_count 로 멱등 보장.
- **[CON]** 시나리오: `coupons` 신규 테이블 — 마이그레이션. `auth/signup` 응답 DTO 변경은 없으므로 외부 계약은 안전(OK).

### 🟢 NOTE (참고 / 추후)

- **[EDGE]** 시나리오: `expires_at = 가입+30일` 의 timezone 기준 미정 (UTC 저장 + 사용자 KST 표시?).
  - 권고: 서버는 UTC 저장, 응답 시 ISO8601. 사양에 명시.
- **[SEC]** 시나리오: 어뷰저의 다중 가입(서로 다른 이메일) 으로 쿠폰 farming — 본 사양 범위 밖이지만 정책 마련 시점 기록.

### 누락된 사양 항목 (질문)

- 1인 1회 의 정의 — 동일 이메일? 동일 디바이스? 동일 결제수단?
- 가입 후 사용자가 본인 쿠폰을 조회·사용하는 API 흐름?
- 쿠폰 만료 후 자동 invalidate 배치가 있나?
- 환영 이메일의 send_at 기준 (가입 즉시 / 가입 직후 N분 후) ?
- 가입 트랜잭션 내 쿠폰 발급 실패 시 가입 자체를 롤백할지, 가입은 살리고 쿠폰만 재시도할지?

### 권장 검증 게이트

- `risk:tx` (users + coupons 멀티 테이블 쓰기 + 외부 메일 비가역)
- `risk:migration` (`coupons` 신규 테이블)
- (`risk:contract` 는 응답 DTO 변경 없음 → 미해당)
