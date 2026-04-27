# Rule 05: API Docs (Backend)

## 목적
`@nestjs/swagger` 로 OpenAPI 스펙을 코드에서 자동 생성하고,
컨트롤러 변경 시 스펙 drift를 CI에서 자동 감지한다.

## 규칙 체크리스트

### Swagger 데코레이터
- [ ] 모든 컨트롤러에 `@ApiTags`, `@ApiBearerAuth` (인증 필요 시)
- [ ] 모든 핸들러에 `@ApiOperation` (summary 필수)
- [ ] 성공/에러 응답마다 `@ApiResponse` (`@ApiOkResponse`, `@ApiCreatedResponse`, `@ApiBadRequestResponse`, `@ApiNotFoundResponse`)
- [ ] DTO 필드에 `@ApiProperty` (example 포함)
- [ ] Response DTO에 `@ApiProperty` 전체 커버

### OpenAPI 스냅샷 drift 검출
- [ ] `scripts/generate-openapi.ts` — 앱 부트스트랩 후 `openapi.json` 파일 저장
- [ ] `openapi.json` 은 git 커밋 대상 (스펙의 SSOT)
- [ ] `scripts/check-openapi-drift.sh` — 현재 생성본과 커밋본 diff → 차이 있으면 exit 1
- [ ] `npm run openapi:generate` + `npm run openapi:check` 스크립트 등록

### 검증 방법
```bash
# Swagger UI 확인
curl http://localhost:3000/api-docs-json | jq '.paths | keys'

# drift 검출
npm run openapi:check

# 데코레이터 누락 컨트롤러 탐지
grep -rn "@Controller" src/ --include="*.ts" | grep -v "@ApiTags"
```
