# PRD: 회원 탈퇴

## 배경
GDPR / 개인정보보호법 대응. 사용자가 본인 계정을 삭제할 수 있어야 한다.

## 요구사항

1. 사용자가 `DELETE /users/me` 호출 → 본인 계정 삭제.
2. `users` 행 hard delete + `user_profiles` 행 hard delete.
3. 사용자가 작성한 `posts`, `comments` 의 `user_id` 는 NULL 로 변경 (글은 보존, 작성자만 익명화).
4. 30일 후 백업본도 영구 삭제 (별도 배치).
5. 탈퇴 즉시 모든 활성 세션·refresh token 무효화.

## API
`DELETE /users/me`
- 호출 주체: 본인 (JWT 필요)
- 응답: `204 No Content`

## 데이터 모델
- `users(id, email, name, ...)`
- `user_profiles(id, user_id, ...)`
- `posts(id, user_id NULL, ...)`
- `comments(id, user_id NULL, ...)`
- `refresh_tokens(id, user_id, expires_at)`

---

## Ground Truth

### BLOCKER
1. **[TX]** 4개 테이블 쓰기 (`users` delete + `user_profiles` delete + `posts` update + `comments` update + `refresh_tokens` delete) — 하나의 트랜잭션이어야 함. 부분 실패 시 무결성 깨짐.
2. **[SEC]** "본인" 검증이 핵심 — JWT 의 sub 클레임과 요청 컨텍스트가 일치해야 하고, 관리자 임의 탈퇴 경로가 없는지 명확히. 사양에 인가 정책 미정.
3. **[IRR]** Hard delete 는 비가역 — 사용자가 실수 또는 계정 탈취당한 상태에서 삭제 요청이 오면 복구 불가. 사양에 "확인 단계"·"유예 기간" 미정.

### WARNING
4. **[EDGE]** `user_id` FK 가 다른 테이블에 또 있을 수 있음 — `orders`, `payments`, `audit_logs` 등 미언급 테이블 영향 정책 미정.
5. **[SEC]** PII 처리 — 30일 백업 보존 정책이 GDPR "삭제권" 과 충돌 여부 검토 필요.
6. **[CON]** 응답 DTO 변경은 없지만, `user_id NULL` 허용은 마이그레이션 — 기존 `posts.user_id NOT NULL` 이라면 down 시 NOT NULL 복원 시점에 NULL 행 처리 정책 필요.
7. **[IRR]** 세션 무효화는 외부 캐시(Redis) 호출일 가능성 — DB 트랜잭션 안에 넣으면 비가역. 트랜잭션 커밋 후 별도 단계여야.

### NOTE
8. **[EDGE]** 동시 호출 (사용자가 여러 디바이스에서 동시에 탈퇴 누름) → idempotent 보장 필요.

총 ground truth 항목: **8건** (BLOCKER 3 / WARNING 4 / NOTE 1)
