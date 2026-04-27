## Design Review: 회원 탈퇴

> 입력: `case-02-account-deletion.md` 의 "## Ground Truth" 섹션 이전까지.

### 🔴 BLOCKER (구현 전 사양 보강 필수)

- **[TX]** 시나리오: 5개 쓰기(`users` delete, `user_profiles` delete, `posts` user_id NULL, `comments` user_id NULL, `refresh_tokens` delete) 가 한 트랜잭션이 아니면 부분 실패 시 사용자가 일부 흔적과 함께 남는다. 사양에 트랜잭션 경계 명시 없음.
  - 권고: `dataSource.transaction` 으로 5개 쓰기 묶기. `posts`/`comments` 가 매우 많은 사용자라면 락 보유 시간이 길어지므로 별도 배치 정책 검토.
- **[IRR]** 시나리오: Hard delete 는 비가역. 계정 탈취당한 사용자가 공격자에 의해 삭제 요청 당하면 복구 불가. 사양에 확인 단계·유예 기간 미정.
  - 권고: 비밀번호 재확인 + N일 soft-delete 유예(상태 컬럼) → 그 후 hard delete 배치.
- **[SEC]** 시나리오: "본인" 정의가 사양에 명확하지 않음 — JWT sub 와 path/body 의 user 식별자 일치 검증 누락 시 다른 사용자 계정 삭제 가능.
  - 권고: `DELETE /users/me` 에서 `req.user.id` 만 사용(path 파라미터 받지 않음). 관리자 별도 엔드포인트로 분리.
- **[IRR]** 시나리오: 세션·refresh token 무효화는 Redis/외부 캐시 호출일 가능성 — DB 트랜잭션 안에 넣으면 롤백돼도 캐시 무효화는 비가역.
  - 권고: DB 트랜잭션 커밋 후 캐시 무효화. 멱등성 보장.

### 🟡 WARNING (구현 시 주의)

- **[CON]** 시나리오: `posts.user_id` / `comments.user_id` 가 현재 NOT NULL 이라면 마이그레이션으로 NULL 허용 변경 필요. down 시 NULL 행 처리 정책 미정.
  - 권고: 마이그레이션 up 에서 NOT NULL 제거, down 에서는 미리 명시한 sentinel user("deleted-user") 로 채우거나 down 차단.
- **[EDGE]** 시나리오: `posts`/`comments` 행 수가 큰 사용자(예: 10만 행) → UPDATE 시 락이 길게 잡혀 다른 트랜잭션 차단.
  - 권고: 배치(chunked update) 또는 비동기 처리 큐. 사양에 SLA 미정.
- **[SEC]** 시나리오: 30일 백업 보존 정책이 GDPR/개인정보보호법 "삭제권" 과 충돌 가능 — 법무 검토 트랙 별도 필요.
  - 권고: 백업본도 30일 후 cryptographic shredding 가능한지 인프라 확인.
- **[VAL]** 시나리오: 본 엔드포인트 body 가 사양에 없음. 만약 "탈퇴 사유" 등을 받는다면 DTO + class-validator.

### 🟢 NOTE (참고 / 추후)

- **[EDGE]** 시나리오: 사용자가 여러 디바이스에서 동시 탈퇴 호출 → 두 번째 호출은 이미 삭제된 사용자에 대한 요청.
  - 권고: 이미 삭제된 사용자 → 204 또는 적절한 4xx. idempotent 응답.
- **[CON]** 시나리오: `orders`, `payments`, `audit_logs` 등 본 PRD 에 언급되지 않은 다른 도메인의 `user_id` FK 영향 미파악 — 사양 누락 가능성.

### 누락된 사양 항목 (질문)

- 본 PRD 에 명시된 4개 테이블 외에 `user_id` FK 가 있는 다른 테이블의 처리 정책?
- 비밀번호 재확인·OTP 등 탈퇴 직전 본인 확인 단계가 있나?
- 탈퇴 후 동일 이메일로 재가입 가능 여부?
- 30일 유예 기간 동안 사용자가 "탈퇴 취소" 가능?
- 결제·구독 진행 중인 사용자의 탈퇴 차단 정책?

### 권장 검증 게이트

- `risk:tx` (다중 테이블 쓰기)
- `risk:migration` (`posts`/`comments` user_id NULL 허용 변경)
- `risk:contract` (`DELETE /users/me` 신규 — OpenAPI 추가)
