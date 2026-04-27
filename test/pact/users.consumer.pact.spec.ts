/**
 * 실험 09: Contract Testing — Consumer 측 계약 정의
 *
 * 프론트엔드(consumer)가 Users API(provider)에서 기대하는 응답 형식을 Pact 계약으로 정의한다.
 * 이 테스트 실행 시 pacts/frontend-app-backend-quality-lab.json 계약 파일이 생성된다.
 *
 * 핵심 검증 목적:
 * 1. Provider가 id / email / name 필드를 반드시 반환해야 한다.
 * 2. passwordHash / password 같은 민감 필드는 응답에 포함되지 않아야 한다.
 * 3. 404 응답에 statusCode / error / message 구조가 있어야 한다.
 */

import * as path from 'path';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';

const provider = new PactV3({
  consumer: 'frontend-app',
  provider: 'backend-quality-lab',
  dir: path.resolve(process.cwd(), 'pacts'),
  logLevel: 'error',
});

// ─────────────────────────────────────────────
// 헬퍼: mock server에 HTTP 요청을 보내는 최소 래퍼
// ─────────────────────────────────────────────
async function httpGet(url: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url);
  const body: unknown = await res.json();
  return { status: res.status, body };
}

async function httpPost(
  url: string,
  data: Record<string, unknown>,
): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body: unknown = await res.json();
  return { status: res.status, body };
}

// ─────────────────────────────────────────────
// 계약 테스트
// ─────────────────────────────────────────────
describe('Users API 계약 (Consumer)', () => {
  // ── GET /users/:id 200 ──────────────────────
  describe('GET /users/:id', () => {
    it('존재하는 사용자 조회 시 id, email, name 필드를 반환한다', async () => {
      provider
        .given('사용자 abc-123이 존재한다')
        .uponReceiving('GET /users/:id 요청')
        .withRequest({
          method: 'GET',
          path: '/users/abc12345-0000-0000-0000-000000000001',
        })
        .willRespondWith({
          status: 200,
          headers: { 'Content-Type': 'application/json' },
          body: MatchersV3.like({
            id: MatchersV3.like('abc12345-0000-0000-0000-000000000001'),
            email: MatchersV3.like('user@example.com'),
            name: MatchersV3.like('홍길동'),
          }),
        });

      await provider.executeTest(async (mockServer) => {
        const { status, body } = await httpGet(
          `${mockServer.url}/users/abc12345-0000-0000-0000-000000000001`,
        );
        const b = body as Record<string, unknown>;

        expect(status).toBe(200);
        expect(b).toHaveProperty('id');
        expect(b).toHaveProperty('email');
        expect(b).toHaveProperty('name');

        // 민감 필드 미포함 — 계약에 없으므로 클라이언트는 기대하지 않음
        expect(b).not.toHaveProperty('passwordHash');
        expect(b).not.toHaveProperty('password');
      });
    });

    // ── GET /users/:id 404 ──────────────────────
    it('존재하지 않는 사용자 조회 시 404와 error 코드를 반환한다', async () => {
      provider
        .given('사용자 not-exist가 존재하지 않는다')
        .uponReceiving('GET /users/not-exist 요청')
        .withRequest({
          method: 'GET',
          path: '/users/00000000-0000-0000-0000-000000000000',
        })
        .willRespondWith({
          status: 404,
          headers: { 'Content-Type': 'application/json' },
          body: MatchersV3.like({
            statusCode: MatchersV3.like(404),
            error: MatchersV3.like('USER_NOT_FOUND'),
            message: MatchersV3.like('사용자를 찾을 수 없습니다'),
          }),
        });

      await provider.executeTest(async (mockServer) => {
        const { status, body } = await httpGet(
          `${mockServer.url}/users/00000000-0000-0000-0000-000000000000`,
        );
        const b = body as Record<string, unknown>;

        expect(status).toBe(404);
        expect(b).toHaveProperty('statusCode', 404);
        expect(b).toHaveProperty('error', 'USER_NOT_FOUND');
        expect(b).toHaveProperty('message');
      });
    });
  });

  // ── POST /users 201 ─────────────────────────
  describe('POST /users', () => {
    it('생성 성공 시 id, email, name 을 반환하며 password/passwordHash 는 미포함이다', async () => {
      provider
        .given('이메일이 중복되지 않는 상태')
        .uponReceiving('POST /users 요청')
        .withRequest({
          method: 'POST',
          path: '/users',
          headers: { 'Content-Type': 'application/json' },
          body: {
            email: 'new@example.com',
            password: 'password123',
            name: '새사용자',
          },
        })
        .willRespondWith({
          status: 201,
          headers: { 'Content-Type': 'application/json' },
          body: MatchersV3.like({
            id: MatchersV3.like('some-uuid-value'),
            email: MatchersV3.like('new@example.com'),
            name: MatchersV3.like('새사용자'),
          }),
        });

      await provider.executeTest(async (mockServer) => {
        const { status, body } = await httpPost(`${mockServer.url}/users`, {
          email: 'new@example.com',
          password: 'password123',
          name: '새사용자',
        });
        const b = body as Record<string, unknown>;

        expect(status).toBe(201);
        expect(b).toHaveProperty('id');
        expect(b).toHaveProperty('email');
        expect(b).toHaveProperty('name');

        // 민감 필드 미포함
        expect(b).not.toHaveProperty('password');
        expect(b).not.toHaveProperty('passwordHash');
      });
    });
  });
});
