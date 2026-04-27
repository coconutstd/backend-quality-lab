# Rule 07: Transaction Boundaries (Backend)

## 목적
여러 테이블/aggregate에 걸친 쓰기 작업은 반드시 트랜잭션으로 묶는다.
외부 API 호출은 트랜잭션 밖으로 분리한다 (side-effect 비가역성).

## 규칙 체크리스트

### 트랜잭션 경계
- [ ] 여러 테이블에 쓰는 서비스 메서드는 `QueryRunner` 또는 `DataSource.transaction()` 사용
- [ ] 외부 API 호출을 DB 트랜잭션 안에 넣지 않는다
- [ ] 실패 시 `rollback()` 명시적 호출 (finally 블록)
- [ ] 트랜잭션 경계는 서비스 레이어 (컨트롤러에서 QueryRunner 직접 조작 금지)

### 탐지 스크립트
- [ ] `scripts/detect-multi-write.sh` — 단일 서비스 메서드에서 복수 `.save()`/`.insert()`/`.update()` 호출 탐지
- [ ] 탐지 결과를 PR 게이트에 포함 예정 (실험 14)

### 검증 방법
```bash
# 멀티 쓰기 패턴 탐지
bash scripts/detect-multi-write.sh

# 트랜잭션 없는 멀티 쓰기 테스트
npm run test:e2e
```
