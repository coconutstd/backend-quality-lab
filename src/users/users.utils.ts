/**
 * 실험 10: Property-based Testing 대상 순수 함수 모음.
 * 도메인 로직을 순수 함수로 추출해 fast-check 불변식 검증에 사용한다.
 * NestJS DI / TypeORM 의존성 없음 — 독립적으로 테스트 가능.
 */

/**
 * 이메일 정규화 — 소문자 변환 + 앞뒤 공백 제거.
 *
 * 불변식:
 *   1. 결과는 항상 소문자 (result === result.toLowerCase())
 *   2. 앞뒤 공백 제거 (normalizeEmail('  x@y.z  ') === normalizeEmail('x@y.z'))
 *   3. 멱등성 (normalizeEmail(normalizeEmail(e)) === normalizeEmail(e))
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * 비밀번호 강도 점수 계산 (0~4).
 *
 * 채점 기준 (각 1점):
 *   - 길이 8자 이상
 *   - 대문자 포함
 *   - 소문자 포함
 *   - 숫자 포함
 *
 * 불변식:
 *   1. 결과는 항상 0 이상 4 이하 정수
 *   2. 빈 문자열은 항상 0점
 */
export function calcPasswordStrength(password: string): number {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  return score;
}

/**
 * 페이지네이션 오프셋 계산.
 *
 * @param page  1-based 페이지 번호 (>= 1)
 * @param limit 페이지당 항목 수 (>= 1)
 * @returns offset = (page - 1) * limit
 *
 * 불변식:
 *   1. page=1이면 offset은 항상 0
 *   2. offset은 항상 0 이상
 *   3. offset === (page - 1) * limit 공식이 항상 성립
 *
 * @throws RangeError page < 1 또는 limit < 1
 */
export function calcPaginationOffset(page: number, limit: number): number {
  if (page < 1) throw new RangeError('page must be >= 1');
  if (limit < 1) throw new RangeError('limit must be >= 1');
  return (page - 1) * limit;
}

/**
 * 객체에 민감 필드가 포함되어 있는지 확인.
 *
 * UserResponseDto 직렬화 후 민감 필드 노출 방지 검증에 사용.
 * 불변식: `plainToInstance(UserResponseDto, rawUser, { excludeExtraneousValues: true })`
 *         결과에는 민감 필드가 없어야 한다.
 */
export function hasSensitiveFields(obj: Record<string, unknown>): boolean {
  const sensitiveKeys = [
    'passwordHash',
    'password',
    'password_hash',
    'token',
    'secret',
  ];
  return sensitiveKeys.some((key) => key in obj);
}
