import { describe, expect, test } from 'vitest';
import { ApiRequestError } from '../../src/api/errors';
import { getSession, sendMove } from '../../src/api/sessionApi';
import { createFakeApi } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

// Amendment 2 of ADR 0019: a plain answer on an encrypted route is trusted only for the pre-decrypt codes, 413 and 429.
const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const MOVE_KEY = '6f1c2a9e-3b1d-4c5e-8a7f-0d9e8c7b6a51';
const JSON_TYPE = { 'Content-Type': 'application/json' };

async function failureOf(run: () => Promise<unknown>): Promise<ApiRequestError> {
  const failure = await run().catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(ApiRequestError);
  return failure as ApiRequestError;
}

describe('a forged plain answer on an encrypted route', () => {
  test.each([200, 409, 412, 422])('a plain %i is result-unknown and its body is not shown', async (status) => {
    const fake = createFakeApi([{ status, body: REFERENCE_SESSION_JSON, plain: true, headers: JSON_TYPE }]);

    const failure = await failureOf(() => getSession(SESSION_ID, fake.fetch));

    expect(failure.code).toBe('NETWORK_ERROR');
    expect(failure.status).toBe(0);
  });

  test('a plain 200 to a move is result-unknown, not a new board', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON, plain: true, headers: JSON_TYPE }]);

    const failure = await failureOf(() => sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', false, fake.fetch));

    expect(failure.code).toBe('NETWORK_ERROR');
  });

  test('a plain 401 SECURE_SESSION_UNKNOWN is still read as that error', async () => {
    const fake = createFakeApi([]);
    const body = '{"code":"SECURE_SESSION_UNKNOWN","message":"Unknown.","requestId":"r-9"}';
    const alwaysUnknown = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
      String(input) === '/api/secure/handshake' ? fake.fetch(input, init) : new Response(body, { status: 401, headers: JSON_TYPE });

    const failure = await failureOf(() => getSession(SESSION_ID, alwaysUnknown as unknown as typeof fetch));

    expect(failure.code).toBe('SECURE_SESSION_UNKNOWN');
  });

  test('a plain 400 DECRYPTION_FAILED is still read as that error', async () => {
    const body = '{"code":"DECRYPTION_FAILED","message":"Could not decrypt.","requestId":"r-8"}';
    const fake = createFakeApi([{ status: 400, body, plain: true, headers: JSON_TYPE }]);

    const failure = await failureOf(() => getSession(SESSION_ID, fake.fetch));

    expect(failure.code).toBe('DECRYPTION_FAILED');
    expect(failure.requestId).toBe('r-8');
  });

  test('a plain 413 is still read as too large', async () => {
    const body = '{"code":"PAYLOAD_TOO_LARGE","message":"Too big.","requestId":"r-7"}';
    const fake = createFakeApi([{ status: 413, body, plain: true, headers: JSON_TYPE }]);

    const failure = await failureOf(() => getSession(SESSION_ID, fake.fetch));

    expect(failure.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
