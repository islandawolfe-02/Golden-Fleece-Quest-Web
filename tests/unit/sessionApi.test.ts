import { describe, expect, test } from 'vitest';
import { askSeer, getSession, sendMove, startSession } from '../../src/api/sessionApi';
import { ApiRequestError } from '../../src/api/errors';
import { sessionKey } from '../../src/api/queryKeys';
import { createFakeApi } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

// Expected paths, headers and bodies are literals from api-endpoints.md and the plan (sections 3.2 and 3.3).
const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const MOVE_KEY = '6f1c2a9e-3b1d-4c5e-8a7f-0d9e8c7b6a51';

function headersOf(init: RequestInit): Record<string, string> {
  return { ...(init.headers as Record<string, string>) };
}

describe('startSession', () => {
  test('startSession posts the board id and returns the envelope with its ETag', async () => {
    const fake = createFakeApi([{ status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"0"' } }]);

    const snapshot = await startSession('reference', fake.fetch);

    expect(fake.requests[0]?.path).toBe('/api/sessions');
    expect(fake.requests[0]?.init.method).toBe('POST');
    expect(fake.requests[0]?.init.body).toBe('{"boardId":"reference"}');
    expect(snapshot.etag).toBe('"0"');
    expect(snapshot.session.sessionId).toBe(SESSION_ID);
  });
});

describe('getSession', () => {
  test('getSession reads the session and its ETag with a GET', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"3"' } }]);

    const snapshot = await getSession(SESSION_ID, fake.fetch);

    expect(fake.requests[0]?.path).toBe(`/api/sessions/${SESSION_ID}`);
    expect(fake.requests[0]?.init.method).toBe('GET');
    expect(snapshot.etag).toBe('"3"');
  });
});

describe('sendMove', () => {
  test('sendMove sends only type and direction in the body', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } }]);

    await sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', false, fake.fetch);

    expect(fake.requests[0]?.path).toBe(`/api/sessions/${SESSION_ID}/actions`);
    expect(fake.requests[0]?.init.method).toBe('POST');
    expect(fake.requests[0]?.init.body).toBe('{"type":"move","direction":"east"}');
  });

  test('sendMove sends If-Match with the stored ETag, quotes kept', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON }]);

    await sendMove(SESSION_ID, 'east', MOVE_KEY, '"2"', false, fake.fetch);

    expect(headersOf(fake.requests[0]?.init ?? {})['If-Match']).toBe('"2"');
  });

  test('sendMove omits If-Match when no ETag is known', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON }]);

    await sendMove(SESSION_ID, 'east', MOVE_KEY, null, false, fake.fetch);

    expect(Object.keys(headersOf(fake.requests[0]?.init ?? {}))).not.toContain('If-Match');
  });

  test('sendMove sends the given Idempotency-Key', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON }]);

    await sendMove(SESSION_ID, 'south', MOVE_KEY, '"0"', false, fake.fetch);

    expect(headersOf(fake.requests[0]?.init ?? {})['Idempotency-Key']).toBe(MOVE_KEY);
  });

  test('X-Training-Failure is sent only when requested', async () => {
    const fake = createFakeApi([
      { status: 200, body: REFERENCE_SESSION_JSON },
      { status: 200, body: REFERENCE_SESSION_JSON },
    ]);

    await sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', true, fake.fetch);
    await sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', false, fake.fetch);

    expect(headersOf(fake.requests[0]?.init ?? {})['X-Training-Failure']).toBe('after-write');
    expect(Object.keys(headersOf(fake.requests[1]?.init ?? {}))).not.toContain('X-Training-Failure');
  });

  test('Idempotent-Replayed is reported as replayed', async () => {
    const fake = createFakeApi([
      { status: 200, body: REFERENCE_SESSION_JSON, headers: { 'Idempotent-Replayed': 'true' } },
      { status: 200, body: REFERENCE_SESSION_JSON },
    ]);

    const replayed = await sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', false, fake.fetch);
    const fresh = await sendMove(SESSION_ID, 'east', MOVE_KEY, '"0"', false, fake.fetch);

    expect(replayed.replayed).toBe(true);
    expect(fresh.replayed).toBe(false);
  });
});

describe('session id check', () => {
  // Literals: the backend's safe-id rule is ^[A-Za-z0-9._-]{1,64}$, and "." or ".." would climb out of /api/sessions.
  const BAD_IDS = ['.', '..', '', 'a/../b', 'a b', 'a?b', 'x'.repeat(65)];

  test.each(BAD_IDS)('getSession refuses the id %j and makes no request', async (badId) => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON }]);

    const failure = await getSession(badId, fake.fetch).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiRequestError);
    expect((failure as ApiRequestError).code).toBe('INVALID_SESSION_ID');
    expect(fake.requests).toHaveLength(0);
  });

  test('sendMove and askSeer refuse a bad id too', async () => {
    const fake = createFakeApi([]);

    const moveFailure = await sendMove('..', 'east', MOVE_KEY, null, false, fake.fetch).catch((error: unknown) => error);
    const seerFailure = await askSeer('..', fake.fetch).catch((error: unknown) => error);

    expect((moveFailure as ApiRequestError).code).toBe('INVALID_SESSION_ID');
    expect((seerFailure as ApiRequestError).code).toBe('INVALID_SESSION_ID');
    expect(fake.requests).toHaveLength(0);
  });

  test('an id with dots, dashes and underscores is accepted', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON }]);

    await getSession('a.b_c-d', fake.fetch);

    expect(fake.requests[0]?.path).toBe('/api/sessions/a.b_c-d');
  });
});

describe('askSeer', () => {
  test('askSeer posts an empty object', async () => {
    const answer = '{"hint":null,"source":"fallback","requestId":"req-1"}';
    const fake = createFakeApi([{ status: 200, body: answer }]);

    const advice = await askSeer(SESSION_ID, fake.fetch);

    expect(fake.requests[0]?.path).toBe(`/api/sessions/${SESSION_ID}/hint`);
    expect(fake.requests[0]?.init.method).toBe('POST');
    expect(fake.requests[0]?.init.body).toBe('{}');
    expect(advice.source).toBe('fallback');
    expect(advice.requestId).toBe('req-1');
  });

  test('a malformed hint body becomes an HTTP_ERROR that keeps the request id', async () => {
    const fake = createFakeApi([{ status: 200, body: '{"source":5}', headers: { 'X-Request-Id': 'req-77' } }]);

    const failure = await askSeer(SESSION_ID, fake.fetch).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiRequestError);
    expect((failure as ApiRequestError).code).toBe('HTTP_ERROR');
    expect((failure as ApiRequestError).requestId).toBe('req-77');
  });
});

describe('query keys', () => {
  test('the session key holds the word session and the id', () => {
    expect(sessionKey(SESSION_ID)).toEqual(['session', SESSION_ID]);
  });
});
