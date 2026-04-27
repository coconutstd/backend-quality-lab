# PRD: 신규 가입 쿠폰 자동 발급

## 배경
신규 가입자에게 5,000원 할인 쿠폰을 자동 발급해 첫 구매 전환율을 올린다.

## 요구사항

1. `POST /auth/signup` 성공 시 신규 사용자에게 쿠폰 1장 자동 발급.
2. 쿠폰 정보는 `coupons` 테이블에 INSERT (`user_id`, `code`, `amount=5000`, `expires_at=가입+30일`).
3. 쿠폰 코드는 12자리 영숫자 랜덤 생성. 중복 시 재시도.
4. 발급 성공 시 환영 이메일에 쿠폰 코드 포함해 발송.
5. 1인 1회 — 이미 발급받은 사용자는 재발급 안 됨.

## API
`POST /auth/signup` (기존)
- body: `{ email, password, name }`
- 응답: `{ userId, accessToken }`  ← 쿠폰 정보는 응답에 포함하지 않음 (이메일로만 전달)

## 데이터 모델
- `coupons(id, user_id, code UNIQUE, amount, expires_at, used_at NULL)` ← 신규

---

## Ground Truth

### BLOCKER
1. **[TX]** `users` insert + `coupons` insert + 이메일 발송 — 이메일은 비가역, 트랜잭션 밖이어야. `users` 와 `coupons` 만 한 트랜잭션. 사양에 트랜잭션 경계 미정.
2. **[EDGE/IRR]** "1인 1회" 보장 방식 미정 — race condition 시 동일 사용자 두 행 INSERT 가능. `coupons.user_id` UNIQUE 제약 또는 row lock 필요. 또는 회원가입 자체가 transactional 이므로 user.id PK 로 자연스럽게 단일화 — 이게 사양 의도인지 검증 필요.
3. **[VAL]** 쿠폰 코드 중복 재시도 로직 — 무한 루프 방지 max retry / 충돌 확률 분석 미정. 12자리 영숫자(62^12) 면 충분히 낮지만 확정 필요.

### WARNING
4. **[SEC]** 이메일 발송 실패 시 — 트랜잭션은 이미 커밋됐는데 사용자는 코드를 모름. 재발송 경로 미정. 사용자가 마이페이지에서 자기 쿠폰 조회 가능해야.
5. **[IRR]** 이메일 발송 retry 시 멱등성 — 같은 쿠폰 코드 N회 메일 가능. 사용자 혼란.
6. **[CON]** `coupons` 신규 테이블 — 마이그레이션. 기존 `auth/signup` 응답 DTO 변경 없음(OK).

### NOTE
7. **[SEC]** 어뷰저가 다중 가입으로 쿠폰 farming — 이메일 unique 외에 IP/디바이스 fingerprint 정책 미정 (Phase D 영역).
8. **[EDGE]** `expires_at = 가입+30일` 의 timezone 기준 미정 (UTC vs KST).

총 ground truth 항목: **8건** (BLOCKER 3 / WARNING 3 / NOTE 2)
