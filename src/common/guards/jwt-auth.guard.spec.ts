import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

function createMockContext(isPublic: boolean): ExecutionContext {
  return {
    getHandler: () => (isPublic ? 'publicHandler' : 'privateHandler'),
    getClass: () => 'SomeController',
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new JwtAuthGuard(reflector);
  });

  describe('@Public() 라우트', () => {
    it('@Public() 핸들러는 인증 없이 통과해야 한다', () => {
      // Given: reflector가 isPublic = true 를 반환하도록 stub
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockImplementation((key: unknown) => {
          if (key === IS_PUBLIC_KEY) return true;
          return undefined;
        });

      const context = createMockContext(true);

      // When
      const result = guard.canActivate(context);

      // Then
      expect(result).toBe(true);
    });
  });

  describe('비공개 라우트', () => {
    it('@Public() 없는 핸들러는 차단해야 한다 (stub 동작)', () => {
      // Given: reflector가 isPublic = false 를 반환
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockImplementation((key: unknown) => {
          if (key === IS_PUBLIC_KEY) return false;
          return undefined;
        });

      const context = createMockContext(false);

      // When
      const result = guard.canActivate(context);

      // Then
      // TODO: 실제 JWT 검증 구현 후 UnauthorizedException 테스트로 교체
      expect(result).toBe(false);
    });
  });
});
