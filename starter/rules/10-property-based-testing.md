# Rule 10: Property-based Testing (Backend)

## 목적
도메인 불변식을 `fast-check` 로 표현해 임의 입력에도 항상 성립해야 하는 속성을 검증한다.
기존 단위 테스트가 못 잡던 경계 조건·엣지케이스를 자동 발견한다.

## 규칙 체크리스트
- [ ] 핵심 도메인 함수에 property spec 작성
- [ ] 불변식: 입력 무관하게 항상 참인 속성 정의
- [ ] 기존 단위 테스트로 못 잡던 버그 사례 1건 이상 포착
- [ ] `npm run test:property` 스크립트 등록

## 검증 방법
```bash
npm run test:property
```
