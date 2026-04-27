import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * 규칙 03: default-deny 인증 가드.
 * - @Public() 메타데이터가 있는 핸들러는 통과.
 * - 그 외 모든 엔드포인트는 차단 (현재는 실험용 stub — 항상 true 반환).
 *
 * TODO(실험 08~): 실제 JWT 검증 추가.
 * Bearer 토큰 추출 → passport-jwt 또는 jose 로 서명 검증 → user 페이로드 주입.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // Stub: 실제 JWT 검증 전까지 차단 (401 반환).
    // 실험 단계에서는 모든 핸들러에 @Public() 을 붙여 테스트.
    return false;
  }
}
