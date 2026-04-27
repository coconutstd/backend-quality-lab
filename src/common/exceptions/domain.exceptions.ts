import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

export class UserNotFoundError extends NotFoundException {
  constructor(id: string) {
    super({ error: 'USER_NOT_FOUND', message: '사용자를 찾을 수 없습니다', id });
  }
}

export class UserAlreadyExistsError extends ConflictException {
  constructor() {
    // 규칙 B3: PII 금지 — 이메일을 메시지에 직접 포함하지 않는다
    super({ error: 'USER_ALREADY_EXISTS', message: '이미 등록된 이메일입니다' });
  }
}

export class InvalidInputError extends BadRequestException {
  constructor(message: string) {
    super({ error: 'INVALID_INPUT', message });
  }
}
