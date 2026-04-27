import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * 규칙 03: default-deny 가드에서 이 데코레이터가 붙은 핸들러는 인증 없이 통과.
 * 공개 엔드포인트에 명시적으로 opt-in 하는 방식 — 가드 없이 방치하는 실수 방지.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
