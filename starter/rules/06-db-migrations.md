# Rule 06: DB Migrations (Backend)

## 목적
스키마 변경을 코드로 추적하고, up/down 양방향 검증으로 비가역적 DB 사고를 방지한다.
`synchronize: true` 는 테스트 전용. 프로덕션은 마이그레이션 강제.

## 규칙 체크리스트

### 마이그레이션 관리
- [ ] `synchronize: false` (프로덕션 AppModule)
- [ ] 모든 스키마 변경은 `npm run migration:generate` 로 생성
- [ ] up → down → re-up 회전 테스트 통과
- [ ] `npm run migration:dry` 로 드라이런 확인 후 적용

### 파일 구조
- [ ] `migrations/` 디렉토리에 타임스탬프 파일명으로 관리
- [ ] `src/data-source.ts` — TypeORM DataSource 설정 (CLI 전용)
- [ ] `.env` 없이도 `DB_*` 환경변수로 실행 가능

### 검증 방법
```bash
npm run migration:generate -- migrations/InitSchema
npm run migration:run
npm run migration:revert
npm run migration:dry
```
