# Rule 08: Structured Logging (Backend)

## 목적
모든 요청이 `requestId` 로 추적 가능하고, 민감 필드는 자동 마스킹된다.
`console.log` 는 코드베이스에서 제거하고 Pino Logger 로 일원화한다.

## 규칙 체크리스트

### Pino 설정
- [ ] `nestjs-pino` + `pino-http` 전역 등록
- [ ] `redact` 옵션으로 `password`, `token`, `authorization`, `secret` 자동 마스킹
- [ ] 프로덕션: JSON 출력 / 로컬: `pino-pretty` 포맷
- [ ] `console.log` 잔존 0건

### requestId 전파
- [ ] 모든 로그에 `requestId` 자동 포함 (pino-http 연동)
- [ ] ExceptionFilter에서 `PinoLogger` 사용 + `requestId` 포함
- [ ] 서비스 레이어에서 `PinoLogger` 사용

### LoggingInterceptor
- [ ] 요청 시작/종료 시 `method`, `path`, `statusCode`, `duration` 로깅
- [ ] 4xx → warn, 5xx → error, 나머지 → log

### 검증 방법
```bash
# console.log 잔존
grep -rn "console\.log\|console\.error\|console\.warn" src/ --include="*.ts" | wc -l

# pino 등록 확인
grep -rn "LoggerModule\|pino" src/ --include="*.ts" | wc -l
```
