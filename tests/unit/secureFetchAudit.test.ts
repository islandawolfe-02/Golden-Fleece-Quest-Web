import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../../src/api/errors';
import { getSession } from '../../src/api/sessionApi';
import { createFakeApi } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

// Expected codes, statuses and header values are literals from ADR 0019 and the audit findings.
const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const OK = { status: 200, body: REFERENCE_SESSION_JSON };
const SECURE_TYPE = 'application/vnd.gfq.secure+json';
const HANDSHAKE_PATH = '/api/secure/handshake';

async function failureOf(call: Promise<unknown>): Promise<ApiRequestError> {
  const error = await call.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(ApiRequestError);
  return error as ApiRequestError;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a browser without WebCrypto (plain HTTP to a LAN address)', () => {
  test('the handshake says it needs HTTPS instead of "server could not be reached"', async () => {
    vi.stubGlobal('crypto', {});
    const fake = createFakeApi([OK]);

    const failure = await failureOf(getSession(SESSION_ID, fake.fetch));

    expect(failure.code).toBe('SECURE_HANDSHAKE_FAILED');
    expect(failure.message).toContain('HTTPS');
    expect(fake.handshakes()).toBe(0);
  });
});

describe('an answer that cannot be decrypted', () => {
  const garbage = '{"v":1,"iv":"AAAAAAAAAAAAAAAA","ct":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}';

  function fetchWithGarbageAnswer(status: number): typeof fetch {
    const fake = createFakeApi([]);
    const wrapped = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      if (String(input) === HANDSHAKE_PATH) {
        return fake.fetch(input, init);
      }
      return new Response(garbage, { status, headers: { 'Content-Type': SECURE_TYPE } });
    };
    return wrapped as typeof fetch;
  }

  test('after a 200 the result is unknown (a lost answer), not a plain failure', async () => {
    const failure = await failureOf(getSession(SESSION_ID, fetchWithGarbageAnswer(200)));

    expect(failure.code).toBe('NETWORK_ERROR');
    expect(failure.status).toBe(0);
  });

  test('after a 201 the result is unknown too', async () => {
    const failure = await failureOf(getSession(SESSION_ID, fetchWithGarbageAnswer(201)));

    expect(failure.code).toBe('NETWORK_ERROR');
  });

  test('after a 409 it stays an HTTP_ERROR with the real status', async () => {
    const failure = await failureOf(getSession(SESSION_ID, fetchWithGarbageAnswer(409)));

    expect(failure.code).toBe('HTTP_ERROR');
    expect(failure.status).toBe(409);
  });
});

describe('two requests that both meet an unknown secure session', () => {
  test('the second does not throw away the fresh session the first one made', async () => {
    const fake = createFakeApi([OK, OK, OK]);
    await getSession(SESSION_ID, fake.fetch);
    fake.forgetSecureSessions();

    await Promise.all([getSession(SESSION_ID, fake.fetch), getSession(SESSION_ID, fake.fetch)]);

    expect(fake.handshakes()).toBe(2); // the first one, plus ONE new one shared by both resends
  });
});

describe('a plain 413 from the edge', () => {
  test('is shown as too large, without trying to decrypt', async () => {
    const fake = createFakeApi([{ status: 413, body: '<html>413 Request Entity Too Large</html>', plain: true }]);

    const failure = await failureOf(getSession(SESSION_ID, fake.fetch));

    expect(failure.code).toBe('PAYLOAD_TOO_LARGE');
    expect(failure.status).toBe(413);
  });

  test('keeps the edge JSON error when it has one', async () => {
    const body = '{"code":"PAYLOAD_TOO_LARGE","message":"Too big.","requestId":"r-9"}';
    const fake = createFakeApi([{ status: 413, body, plain: true, headers: { 'Content-Type': 'application/json' } }]);

    const failure = await failureOf(getSession(SESSION_ID, fake.fetch));

    expect(failure.requestId).toBe('r-9');
  });
});

describe('a handshake answer that looks wrong', () => {
  const GOOD_ID = '0123456789abcdef0123456789abcdef';
  // 65 bytes of base64url ("A" x 87 = 65 bytes) and 64 bytes ("A" x 86 = 64 bytes).
  const KEY_65 = 'A'.repeat(87);
  const KEY_64 = 'A'.repeat(86);

  function handshakeAnswering(secureSessionId: string, serverPublicKey: string): typeof fetch {
    const answer = JSON.stringify({ v: 1, secureSessionId, serverPublicKey, salt: 'AAAA', expiresInSeconds: 1800 });
    return (async () => new Response(answer, { status: 200, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch;
  }

  test.each([
    ['a session id that is not 32 lowercase hex characters', 'NOT-HEX', KEY_65],
    ['an uppercase session id', GOOD_ID.toUpperCase(), KEY_65],
    ['a server key of 64 bytes', GOOD_ID, KEY_64],
    ['a server key that is not base64url', GOOD_ID, 'not base64url!'],
  ])('rejects %s', async (_name, id, key) => {
    const failure = await failureOf(getSession(SESSION_ID, handshakeAnswering(id, key)));

    expect(failure.code).toBe('SECURE_HANDSHAKE_FAILED');
  });
});
