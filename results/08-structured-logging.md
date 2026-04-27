# 실험 08: Structured Logging — 결과

## 날짜
2026-04-23

## 체크리스트

### Pino 설정
- [x] `nestjs-pino` + `pino-http` 전역 등록 — `LoggerModule.forRootAsync` (ConfigService DI, 규칙 B4 준수)
- [x] `redact` 옵션으로 `password`, `token`, `authorization`, `secret` 자동 마스킹
- [x] 프로덕션: JSON 출력 / 로컬: `pino-pretty` (colorize + singleLine)
- [x] `console.log` 잔존 0건

### requestId 전파
- [x] 모든 로그에 `requestId` 자동 포함 (`customProps` + `genReqId` 연동)
- [x] ExceptionFilter에서 `PinoLogger` 사용 + `requestId` 포함
- [x] 서비스 레이어(`UsersService`)에서 `PinoLogger` 사용

### LoggingInterceptor
- [x] 요청 완료 시 `method`, `path`, `statusCode`, `duration` 구조화 로깅
- [x] 4xx → warn, 5xx → error, 나머지 → info

## 검증 수치

| 항목 | 결과 |
|---|---|
| `console.log` 잔존 | 0 |
| `any` 잔존 (src/에서) | 0 |
| `tsc --noEmit` | 오류 없음 |
| 단위 테스트 | 50/50 통과 |
| 통합 테스트 (testcontainers) | 포함 — 전체 통과 |

## 주요 결정 사항

### AllExceptionsFilter DI 방식 변경
기존에 `main.ts`에서 `app.useGlobalFilters(new AllExceptionsFilter())`로 수동 인스턴스화하던
방식을 `APP_FILTER` 토큰으로 전환했다. PinoLogger DI 주입을 받으려면 NestJS DI 컨테이너가
관리해야 하기 때문이다.

### 테스트에서 생성자 직접 인스턴스화 유지
`AllExceptionsFilter(mockLogger, false)` 패턴으로 단위 테스트 및 컨트롤러 통합 테스트에서는
DI 없이 직접 인스턴스화한다. 두 번째 `isProduction` 파라미터를 optional로 설계해 기존 테스트
코드와 호환성 유지.

### 통합 테스트에 `LoggerModule.forRoot({ pinoHttp: { level: 'silent' } })` 추가
`UsersModule`을 직접 임포트하는 testcontainers 통합 테스트에 LoggerModule을 추가해야 했다.
`level: 'silent'`로 테스트 중 로그 출력을 억제한다.

### `genReqId` 타입 안전 처리
pino-http의 `GenReqId` 타입은 `IncomingMessage`를 파라미터로 요구한다.
`IncomingMessage & { requestId?: string }` 교차 타입으로 RequestIdMiddleware와의 연결을
타입 안전하게 표현했다.

## 한계 및 관찰

- `pino-http`의 자동 요청 로깅과 `LoggingInterceptor`가 동시에 동작하므로 요청마다
  두 개의 로그 라인이 생성된다. 필요하면 `pino-http`의 `autoLogging: false`로 비활성화하고
  LoggingInterceptor만 남기는 방향을 고려할 수 있다.
- 현재 `requestId`는 `customProps`로 모든 로그에 포함되나, pino-http가 생성하는
  `req`/`res` 자동 로그의 경우 `req.id` 필드와 별도로 `requestId`가 중복될 수 있다.
