/**
 * 실험 10: Property-based Testing
 *
 * fast-check 로 도메인 불변식을 100회 이상의 임의 입력에 대해 검증한다.
 * 기존 단위 테스트(users.service.spec.ts)가 다루지 않는 경계 조건을 자동 탐색.
 */
import * as fc from 'fast-check';
import { plainToInstance } from 'class-transformer';
import { UserResponseDto } from './dto/user-response.dto';
import {
  calcPaginationOffset,
  calcPasswordStrength,
  hasSensitiveFields,
  normalizeEmail,
} from './users.utils';

describe('Property-based Tests — users 도메인', () => {
  // ────────────────────────────────────────────────
  // normalizeEmail
  // ────────────────────────────────────────────────
  describe('normalizeEmail', () => {
    it('[불변식] 결과는 항상 소문자여야 한다', () => {
      fc.assert(
        fc.property(fc.emailAddress(), (email) => {
          const result = normalizeEmail(email);
          return result === result.toLowerCase();
        }),
      );
    });

    it('[불변식] 앞뒤 공백이 제거돼야 한다', () => {
      fc.assert(
        fc.property(fc.emailAddress(), (email) => {
          const padded = `  ${email}  `;
          return normalizeEmail(padded) === normalizeEmail(email);
        }),
      );
    });

    it('[불변식] 멱등성 — 두 번 적용해도 결과가 같아야 한다', () => {
      fc.assert(
        fc.property(fc.emailAddress(), (email) => {
          return normalizeEmail(normalizeEmail(email)) === normalizeEmail(email);
        }),
      );
    });
  });

  // ────────────────────────────────────────────────
  // calcPasswordStrength
  // ────────────────────────────────────────────────
  describe('calcPasswordStrength', () => {
    it('[불변식] 결과는 항상 0~4 사이 정수여야 한다', () => {
      fc.assert(
        fc.property(fc.string(), (password) => {
          const score = calcPasswordStrength(password);
          return Number.isInteger(score) && score >= 0 && score <= 4;
        }),
      );
    });

    it('[불변식] 빈 문자열은 항상 0점이어야 한다', () => {
      expect(calcPasswordStrength('')).toBe(0);
    });

    it('[불변식] 8자 이상 문자열도 항상 0~4 범위를 유지해야 한다', () => {
      fc.assert(
        fc.property(fc.string({ minLength: 8 }), (password) => {
          const score = calcPasswordStrength(password);
          return score >= 0 && score <= 4;
        }),
      );
    });

    it('[경계] 대/소문자 + 숫자 포함 8자 이상이면 반드시 4점이어야 한다', () => {
      /**
       * fast-check v4의 stringMatching은 lookahead(?=...)를 미구현 — 조합형 arbitrary로 대체.
       * 필수 문자(대/소/숫자 각 1개 + 패딩)를 직접 조합해 4점 조건을 만족하는 비밀번호 생성.
       * 이 접근 자체가 fast-check v4 엔진 제약 발견의 실험적 증거다.
       */
      const qualifyingPassword = fc
        .tuple(
          fc.stringMatching(/[A-Z]/),   // 대문자 1개 이상
          fc.stringMatching(/[a-z]/),   // 소문자 1개 이상
          fc.stringMatching(/[0-9]/),   // 숫자 1개 이상
          fc.string({ minLength: 5 }),  // 패딩 (총 8자 이상 보장)
        )
        .map(([upper, lower, digit, pad]) => upper + lower + digit + pad);

      fc.assert(
        fc.property(qualifyingPassword, (password) => {
          return calcPasswordStrength(password) === 4;
        }),
      );
    });
  });

  // ────────────────────────────────────────────────
  // calcPaginationOffset
  // ────────────────────────────────────────────────
  describe('calcPaginationOffset', () => {
    it('[불변식] page=1이면 offset은 항상 0이어야 한다', () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 1000 }), (limit) => {
          return calcPaginationOffset(1, limit) === 0;
        }),
      );
    });

    it('[불변식] offset은 항상 0 이상이어야 한다', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 10_000 }),
          fc.integer({ min: 1, max: 100 }),
          (page, limit) => {
            return calcPaginationOffset(page, limit) >= 0;
          },
        ),
      );
    });

    it('[불변식] offset === (page-1) * limit 공식이 항상 성립해야 한다', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 10_000 }),
          fc.integer({ min: 1, max: 100 }),
          (page, limit) => {
            return calcPaginationOffset(page, limit) === (page - 1) * limit;
          },
        ),
      );
    });

    it('[경계] page=0이면 RangeError를 던져야 한다', () => {
      expect(() => calcPaginationOffset(0, 10)).toThrow(RangeError);
    });

    it('[경계] page <= 0 이면 항상 RangeError를 던져야 한다', () => {
      fc.assert(
        fc.property(fc.integer({ max: 0 }), (page) => {
          let threw = false;
          try {
            calcPaginationOffset(page, 10);
          } catch {
            threw = true;
          }
          return threw;
        }),
      );
    });

    it('[경계] limit <= 0 이면 항상 RangeError를 던져야 한다', () => {
      fc.assert(
        fc.property(fc.integer({ max: 0 }), (limit) => {
          let threw = false;
          try {
            calcPaginationOffset(1, limit);
          } catch {
            threw = true;
          }
          return threw;
        }),
      );
    });
  });

  // ────────────────────────────────────────────────
  // hasSensitiveFields + UserResponseDto 직렬화
  // ────────────────────────────────────────────────
  describe('hasSensitiveFields — UserResponseDto 민감 필드 노출 방지', () => {
    it('[불변식] plainToInstance(UserResponseDto) 결과에는 민감 필드가 없어야 한다', () => {
      fc.assert(
        fc.property(
          fc.record({
            id: fc.uuid(),
            email: fc.emailAddress(),
            name: fc.string({ minLength: 1 }),
            passwordHash: fc.string(), // entity에는 있지만 DTO에는 없어야 함
            password: fc.string(), // CreateUserDto 입력이지만 응답에는 없어야 함
          }),
          (rawUser) => {
            const dto = plainToInstance(UserResponseDto, rawUser, {
              excludeExtraneousValues: true,
            });
            return !hasSensitiveFields(dto as unknown as Record<string, unknown>);
          },
        ),
      );
    });

    it('[불변식] 어떤 임의 객체에 passwordHash가 있으면 hasSensitiveFields는 true를 반환한다', () => {
      fc.assert(
        fc.property(
          fc.record({ passwordHash: fc.string() }),
          (obj) => hasSensitiveFields(obj as Record<string, unknown>) === true,
        ),
      );
    });

    it('[불변식] id + email + name 만 있는 객체는 민감 필드가 없어야 한다', () => {
      fc.assert(
        fc.property(
          fc.record({
            id: fc.uuid(),
            email: fc.emailAddress(),
            name: fc.string({ minLength: 1 }),
          }),
          (obj) =>
            !hasSensitiveFields(obj as unknown as Record<string, unknown>),
        ),
      );
    });
  });
});
