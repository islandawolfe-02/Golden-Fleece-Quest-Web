import { describe, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../../src/api/errors';
import { getSession, sendMove, startSession } from '../../src/api/sessionApi';
import { createFakeApi } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

// Expected paths, codes and header names are literals from ADR 0019 (the wire contract).
const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const MOVE_KEY = '6f1c2a9e-3b1d-4c5e-8a7f-0d9e8c7b6a51';
const OK = { status: 200, body: REFERENCE_SESSION_JSON };

/** The fake with a spy in front, so a test can see the bytes that really travel (the ciphertext). */
function spiedFake(answers: Parameters<typeof createFakeApi>[0]): { fake: ReturnType<typeof createFakeApi>; wire: ReturnType<typeof vi.fn> } {
  const fake = createFakeApi(answers);
  const wire = vi.fn(fake.fetch);
  return { fake: { ...fake, fetch: wire as unknown as typeof fetch }, wire };
}

describe('the encrypting client', () => {
  test('a move body travels as an envelope, never as plain JSON, with the secure header', async () => {
    const { fake, wire } = spiedFake([{ ...OK, headers: { ETag: '"1"' } }]);

    await sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', false, fake.fetch);

    const [, init] = wire.mock.calls[1] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/vnd.gfq.secure+json');
    expect(headers['X-Secure-Session']).toMatch(/^[0-9a-f]{32}$/);
    expect(String(init.body)).not.toContain('east');
    expect(Object.keys(JSON.parse(String(init.body)) as object)).toEqual(['v', 'iv', 'ct']);
    expect(fake.requests[0]?.init.body).toBe('{"type":"move","direction":"east"}');
  });

  test('a GET sends the header and no body', async () => {
    const { fake, wire } = spiedFake([OK]);

    await getSession(SESSION_ID, fake.fetch);

    const [, init] = wire.mock.calls[1] as [string, RequestInit];
    expect((init.headers as Record<string, string>)['X-Secure-Session']).toMatch(/^[0-9a-f]{32}$/);
    expect(init.body).toBeUndefined();
  });

  test('one handshake serves many calls', async () => {
    const fake = createFakeApi([OK, OK, OK]);

    await getSession(SESSION_ID, fake.fetch);
    await getSession(SESSION_ID, fake.fetch);
    await startSession('reference', fake.fetch);

    expect(fake.handshakes()).toBe(1);
  });

  test('the answer is decrypted, headers kept', async () => {
    const fake = createFakeApi([{ ...OK, headers: { ETag: '"7"' } }]);

    const snapshot = await getSession(SESSION_ID, fake.fetch);

    expect(snapshot.etag).toBe('"7"');
    expect(snapshot.session.sessionId).toBe(SESSION_ID);
  });

  test('an encrypted error keeps its code and request id', async () => {
    const body = '{"code":"GAME_COMPLETE","message":"The game is finished.","requestId":"r-1"}';
    const fake = createFakeApi([{ status: 409, body }]);

    const failure = await sendMove(SESSION_ID, 'west', MOVE_KEY, null, false, fake.fetch).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiRequestError);
    expect((failure as ApiRequestError).code).toBe('GAME_COMPLETE');
    expect((failure as ApiRequestError).requestId).toBe('r-1');
  });

  test('a plain error from the middleware is read as before', async () => {
    const body = '{"code":"TOO_MANY_REQUESTS","message":"Slow down.","requestId":"r-2"}';
    const fake = createFakeApi([{ status: 429, body, plain: true, headers: { 'Content-Type': 'application/json' } }]);

    const failure = await getSession(SESSION_ID, fake.fetch).catch((error: unknown) => error);

    expect((failure as ApiRequestError).code).toBe('TOO_MANY_REQUESTS');
  });
});

describe('an unknown secure session (server restart)', () => {
  test('re-handshakes once and resends the same request with the same Idempotency-Key and If-Match', async () => {
    const fake = createFakeApi([OK, { ...OK, headers: { ETag: '"1"' } }]);
    await getSession(SESSION_ID, fake.fetch);
    fake.forgetSecureSessions();

    const result = await sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', false, fake.fetch);

    expect(fake.handshakes()).toBe(2);
    expect(result.snapshot.etag).toBe('"1"');
    const headers = fake.requests[1]?.init.headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toBe(MOVE_KEY);
    expect(headers['If-Match']).toBe('"0"');
    expect(fake.requests).toHaveLength(2);
  });

  test('a second 401 is shown as an error, not retried again', async () => {
    const fake = createFakeApi([]);
    const alwaysUnknown = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      if (String(input) === '/api/secure/handshake') {
        return fake.fetch(input, init);
      }
      const body = '{"code":"SECURE_SESSION_UNKNOWN","message":"Unknown.","requestId":"r-3"}';
      return new Response(body, { status: 401, headers: { 'Content-Type': 'application/json' } });
    });

    const failure = await getSession(SESSION_ID, alwaysUnknown as unknown as typeof fetch).catch((error: unknown) => error);

    expect((failure as ApiRequestError).code).toBe('SECURE_SESSION_UNKNOWN');
    expect(alwaysUnknown).toHaveBeenCalledTimes(4); // handshake, request, handshake, request
  });
});

describe('a failed handshake', () => {
  test('shows the server code and request id', async () => {
    const body = '{"code":"INVALID_REQUEST","message":"Bad key.","requestId":"r-4"}';
    const broken = async (): Promise<Response> => new Response(body, { status: 400, headers: { 'Content-Type': 'application/json' } });

    const failure = await getSession(SESSION_ID, broken as unknown as typeof fetch).catch((error: unknown) => error);

    expect((failure as ApiRequestError).code).toBe('INVALID_REQUEST');
    expect((failure as ApiRequestError).requestId).toBe('r-4');
  });

  test('an error page is a clear SECURE_HANDSHAKE_FAILED', async () => {
    const broken = async (): Promise<Response> => new Response('<html>bad gateway</html>', { status: 502 });

    const failure = await getSession(SESSION_ID, broken as unknown as typeof fetch).catch((error: unknown) => error);

    expect((failure as ApiRequestError).code).toBe('SECURE_HANDSHAKE_FAILED');
    expect((failure as ApiRequestError).status).toBe(502);
  });

  test('a lost connection during the handshake is a NETWORK_ERROR', async () => {
    const down = async (): Promise<Response> => Promise.reject(new TypeError('Failed to fetch'));

    const failure = await getSession(SESSION_ID, down as unknown as typeof fetch).catch((error: unknown) => error);

    expect((failure as ApiRequestError).code).toBe('NETWORK_ERROR');
  });
});
