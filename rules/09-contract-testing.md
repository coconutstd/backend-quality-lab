# Rule 09: Contract Testing (Backend)

## 목적
Consumer(프론트/다른 서비스)가 기대하는 응답 계약을 Provider(백엔드)가 CI에서 검증한다.
응답 필드 삭제·타입 변경 시 배포 전 감지.

## 규칙 체크리스트

### Pact 구조
- [ ] Consumer 테스트 — 기대 응답 계약 정의 → `pacts/` 에 JSON 파일 생성
- [ ] Provider 테스트 — 계약 파일 로드 → 실제 앱 응답과 대조
- [ ] 계약 파일(`pacts/*.json`)은 git 커밋 대상 (계약의 SSOT)
- [ ] 고의로 응답 필드 삭제 시 Provider 테스트 fail 확인

### 계약 범위 (Users API)
- `GET /users/:id` 200 — id, email, name 반환, passwordHash 미포함
- `GET /users/:id` 404 — statusCode, error, message 반환
- `POST /users` 201 — id, email, name 반환, password/passwordHash 미포함

### 검증 방법
```bash
npm run test:pact:consumer   # 계약 생성 (pacts/*.json 파일 생성)
npm run test:pact:provider   # 계약 검증 (실제 앱 vs 계약 대조)
```

### 실험 목적 핵심 증명
1. Consumer 테스트로 `pacts/frontend-app-backend-quality-lab.json` 생성
2. Provider가 응답 필드를 삭제하면 Provider 테스트 fail
3. Consumer 계약에 없는 필드(passwordHash)는 응답에 포함되지 않음

### 주의 사항
- Provider 테스트는 testcontainers Postgres가 필요하므로 Docker 필수
- `pacts/` 디렉토리는 `.gitignore`에서 제외(git 추적 대상)
- Consumer/Provider 테스트는 기본 `npm test` suite에서 분리 (별도 Jest 설정)
