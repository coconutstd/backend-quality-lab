import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

/** Express Request 에 requestId 를 추가하기 위한 타입 확장 */
export interface RequestWithId extends Request {
  requestId: string;
}

/**
 * 모든 요청에 고유한 requestId 를 주입한다.
 * - 클라이언트가 X-Request-Id 헤더를 제공하면 그것을 사용 (외부 트레이싱 연동)
 * - 없으면 서버에서 UUID v4 생성
 * - 응답 헤더 X-Request-Id 로 항상 반환
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && incoming.length > 0 ? incoming : uuidv4();

    (req as RequestWithId).requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    next();
  }
}
