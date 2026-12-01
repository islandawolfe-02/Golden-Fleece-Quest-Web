import { describe, expect, test } from 'vitest';
import { request } from '../../src/api/client';
import { ApiRequestError } from '../../src/api/errors';
import { createPlainFakeApi } from '../support/fakeApi';

// Expected values are literals taken from api-endpoints.md (the error body is { code, message, requestId }).
const WALL_ERROR_BODY = '{"code":"ILLEGAL_ACTION","message":"A wall blocks that move.","requestId":"req-abc123"}';

async function failureOf(fetchFunction: typeof fetch): Promise<ApiRequestError> {
  try {
    await request('/api/sessions/s1/actions', { method: 'POST' }, fetchFunction);
  } catch (error) {
    if (error instanceof ApiRequestError) {
      return error;
    }
    throw error;
  }
  throw new Error('request did not throw');
}

describe('request', () => {
  test('request throws ApiRequestError with code, message and requestId from the body', async () => {
    const fake = createPlainFakeApi([{ status: 409, body: WALL_ERROR_BODY, headers: { 'X-Request-Id': 'header-id' } }]);

    const error = await failureOf(fake.fetch);

    expect(fake.requests.length).toBe(1);
    expect(error.status).toBe(409);
    expect(error.code).toBe('ILLEGAL_ACTION');
    expect(error.message).toBe('A wall blocks that move.');
    expect(error.requestId).toBe('req-abc123');
  });

  test('request reads the request id from the X-Request-Id header when the body is not JSON', async () => {
    const fake = createPlainFakeApi([{ status: 502, body: '<html>Bad Gateway</html>', headers: { 'X-Request-Id': 'edge-77' } }]);

    const error = await failureOf(fake.fetch);

    expect(error.requestId).toBe('edge-77');
  });

  test('a thrown fetch becomes NETWORK_ERROR', async () => {
    const fake = createPlainFakeApi(['network-failure']);

    const error = await failureOf(fake.fetch);

    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.status).toBe(0);
    expect(error.requestId).toBeNull();
  });

  test('a non-JSON error page becomes HTTP_ERROR', async () => {
    const fake = createPlainFakeApi([{ status: 504, body: '<html>Gateway Time-out</html>' }]);

    const error = await failureOf(fake.fetch);

    expect(error.code).toBe('HTTP_ERROR');
    expect(error.status).toBe(504);
  });

  test('request returns the parsed JSON and headers on success', async () => {
    const fake = createPlainFakeApi([{ status: 200, body: '{"ok":true}', headers: { ETag: '"3"' } }]);

    const response = await request('/api/sessions/s1', {}, fake.fetch);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(response.headers.get('ETag')).toBe('"3"');
  });
});

describe('Retry-After', () => {
  const busyBody = '{"code":"TOO_MANY_REQUESTS","message":"Slow down.","requestId":"r1"}';

  test('Retry-After seconds are read', async () => {
    const fake = createPlainFakeApi([{ status: 429, body: busyBody, headers: { 'Retry-After': '7' } }]);

    const error = await failureOf(fake.fetch);

    expect(error.retryAfterSeconds).toBe(7);
  });

  test('a missing Retry-After gives null', async () => {
    const fake = createPlainFakeApi([{ status: 429, body: busyBody }]);

    const error = await failureOf(fake.fetch);

    expect(error.retryAfterSeconds).toBeNull();
  });

  test('an odd Retry-After value (a date) gives null', async () => {
    const fake = createPlainFakeApi([{ status: 429, body: busyBody, headers: { 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' } }]);

    const error = await failureOf(fake.fetch);

    expect(error.retryAfterSeconds).toBeNull();
  });
});

describe('request failures that are not an HTTP answer', () => {
  test('an AbortError from a cancelled request is rethrown, not turned into NETWORK_ERROR', async () => {
    const cancelled = new DOMException('The operation was aborted.', 'AbortError');
    const abortingFetch = (): Promise<Response> => Promise.reject(cancelled);

    await expect(request('/api/sessions/s1', {}, abortingFetch as typeof fetch)).rejects.toBe(cancelled);
  });

  test('a really aborted fetch is rethrown as an AbortError, not turned into NETWORK_ERROR', async () => {
    // The real fetch builds its own AbortError, from a different realm than jsdom's DOMException (127.0.0.1 only, never connects).
    const controller = new AbortController();
    controller.abort();

    const failure = await request('http://127.0.0.1:9/never', { signal: controller.signal }).catch((error: unknown) => error);

    expect(failure).not.toBeInstanceOf(ApiRequestError);
    expect((failure as Error).name).toBe('AbortError');
  });

  test('a body that fails while it is being read becomes NETWORK_ERROR, not a raw TypeError', async () => {
    const brokenBody = {
      ok: true,
      status: 200,
      headers: new Headers(),
      text: () => Promise.reject(new TypeError('terminated')),
    };
    const brokenFetch = (): Promise<Response> => Promise.resolve(brokenBody as unknown as Response);

    const error = await failureOf(brokenFetch as typeof fetch);

    expect(error.code).toBe('NETWORK_ERROR');
    expect(error.status).toBe(0);
  });
});
