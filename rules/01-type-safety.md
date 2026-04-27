# Rule 01: Type Safety (Backend)

## 목적
백엔드의 타입 경계를 **DTO / Entity / Response** 3 계층으로 분리하고, 각 계층에서 `any` 를 제로로 유지한다.
프론트와 달리 백엔드의 타입 안정성은 DB·API 계약·트랜잭션 경계까지 전파된다.

## 규칙 체크리스트

### 타입 기본
- [ ] `any` 사용 금지 (불가피한 경우 `unknown` + 타입 가드 / class-validator)
- [ ] 암묵적 any 금지 (`noImplicitAny: true`, `strict: true`)
- [ ] 함수 파라미터·반환 타입 명시
- [ ] `as` 강제 캐스팅 최소화 — 타입 가드 또는 런타임 검증으로 대체

### 컨트롤러 경계 (DTO)
- [ ] 모든 `@Body()` / `@Query()` / `@Param()` 은 DTO 클래스로 타입 지정
- [ ] DTO 에 `class-validator` 데코레이터 (`@IsString`, `@IsEmail`, `@MinLength`, ...)
- [ ] 전역 `ValidationPipe` 등록 (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`)
- [ ] 숫자 파라미터는 `ParseIntPipe`, UUID 는 `ParseUUIDPipe`

### 서비스 경계
- [ ] 서비스 메서드는 "검증된 입력" 만 받는다 — 타입이 신뢰 경계
- [ ] 외부 API 응답은 `unknown` 으로 받고 zod 또는 class-transformer 로 검증

### Entity ↔ Response 분리
- [ ] Entity 를 그대로 응답에 노출 금지 (내부 컬럼 유출)
- [ ] Response DTO 별도 정의 — 또는 `@Exclude()` / `class-transformer` 로 필터링
- [ ] 비밀번호·해시·토큰 필드는 `@Exclude()` 기본값

## 나쁜 예

```typescript
// ❌ any 와 검증 없는 body
@Post()
create(@Body() body: any) {
  return this.svc.create(body)
}

// ❌ entity 를 그대로 노출
@Get(':id')
findOne(@Param('id') id: string): Promise<User> {
  return this.repo.findOneByOrFail({ id: +id })  // password_hash 까지 노출
}

// ❌ 외부 API 를 any 로
const res = await fetch(url)
const data: any = await res.json()
return data.something
```

## 좋은 예

```typescript
// ✅ DTO + ValidationPipe
export class CreateUserDto {
  @IsEmail()
  email!: string

  @IsString()
  @MinLength(8)
  password!: string
}

@Post()
create(@Body() dto: CreateUserDto) {
  return this.svc.create(dto)
}

// ✅ Response DTO 분리
export class UserResponseDto {
  id!: string
  email!: string
  // password_hash 없음
}

@Get(':id')
async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<UserResponseDto> {
  const user = await this.svc.findOne(id)
  return plainToInstance(UserResponseDto, user, { excludeExtraneousValues: true })
}

// ✅ 외부 API 는 unknown → 검증
const raw: unknown = await res.json()
const parsed = ExternalUserSchema.parse(raw)  // zod
return parsed
```

## 검증 방법

```bash
# any 잔존 개수
grep -rn ": any\b\|<any>\|as any\b" src/ --include="*.ts" | wc -l

# TypeScript strict
npx tsc --noEmit

# DTO 없는 @Body 의심 — 수동 검토
grep -rn "@Body()" src/ --include="*.ts" | grep -v ": [A-Z]"
```

## 적용 대상 (실험 01 결과물이 여기 채워짐)
- `src/**/*.controller.ts`
- `src/**/dto/*.ts`
- `src/**/entities/*.ts`
