# Rule 02: Error Handling (Backend)

## 목적
모든 실패 경로에 일관된 응답 포맷과 로그 트레이스를 보장한다.
HTTP 응답·로그·클라이언트 UX 가 **한 번의 예외로 동시에 정합** 하게 만든다.

## 규칙 체크리스트

### 예외 계층
- [ ] 도메인 예외는 `HttpException` 상속으로 정의 (`UserNotFoundError extends NotFoundException`)
- [ ] 서비스 레이어에서 DB / 외부 API 에러를 도메인 예외로 변환 (raw 에러 유출 금지)
- [ ] 전역 `ExceptionFilter` 로 표준 응답 포맷 고정

### 표준 에러 응답
```json
{
  "statusCode": 404,
  "error": "USER_NOT_FOUND",
  "message": "사용자를 찾을 수 없습니다",
  "requestId": "uuid-...",
  "timestamp": "2026-04-23T12:34:56.789Z"
}
```
- [ ] 에러 코드 (기계 식별용) + 사용자 메시지 (UI 표시용) 분리
- [ ] `requestId` 전파 — 로그와 응답이 같은 ID 공유
- [ ] PII / secret / stack trace 는 프로덕션 응답에서 제외

### async/await 규율
- [ ] 모든 `await` 는 try-catch 또는 상위 ExceptionFilter 로 흡수
- [ ] fire-and-forget (`.catch(() => {})`) 금지 — 최소한 로그
- [ ] 외부 API 호출에 timeout + retry 정책 명시

### 로깅
- [ ] 에러 로그에는 `requestId`, `userId`, `path`, `stack`, `causedBy` 포함
- [ ] 4xx (클라이언트 오류) 는 info/warn, 5xx 는 error
- [ ] 중복 로깅 방지 — 하위에서 이미 로그했으면 상위는 re-throw 만

## 나쁜 예

```typescript
// ❌ raw 에러 유출 + 로그 없음
@Get(':id')
async find(@Param('id') id: string) {
  return this.repo.findOneByOrFail({ id })  // TypeORM EntityNotFoundError 그대로 500
}

// ❌ fire-and-forget
notifier.send(msg).catch(() => {})

// ❌ message 에 PII
throw new BadRequestException(`User ${email} already exists`)
```

## 좋은 예

```typescript
// ✅ 도메인 예외로 변환
async findOne(id: string) {
  const user = await this.repo.findOneBy({ id })
  if (!user) throw new UserNotFoundError(id)
  return user
}

// ✅ 전역 ExceptionFilter
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const res = ctx.getResponse()
    const req = ctx.getRequest()
    const status = exception instanceof HttpException ? exception.getStatus() : 500
    const body = toErrorBody(exception, req.requestId)
    this.logger.error({ err: exception, requestId: req.requestId, path: req.url })
    res.status(status).json(body)
  }
}

// ✅ 외부 API timeout
const res = await firstValueFrom(
  this.http.get(url).pipe(timeout(3000), retry({ count: 2, delay: 200 })),
)
```

## 검증 방법

```bash
# fire-and-forget 의심
grep -rn "\.catch(() => {})\|\.catch(() => null)" src/ --include="*.ts"

# raw console.log 에러
grep -rn "console\.\(log\|error\).*err" src/ --include="*.ts"

# 표준 필터 등록 여부
grep -rn "APP_FILTER\|useGlobalFilters" src/ --include="*.ts"
```
