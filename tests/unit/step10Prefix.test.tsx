// Step 10 pre-fixes (the parent's review of step 9): one reference board id, Try again after a deliberate failure,
// a wait that survives New game, the 1 second minimum, no "HTTP 0", and a Try again that forgets an old session.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { ApiRequestError } from '../../src/api/errors';
import { parseSessionEnvelope } from '../../src/api/parse';
import { sessionKey } from '../../src/api/queryKeys';
import { describeError, retryWaitSeconds } from '../../src/copy/messages';
import { createQueryClient } from '../../src/game/queryClient';
import { useMove } from '../../src/game/useMove';
import { useRetryWait } from '../../src/game/useRetryWait';
import { startNewVoyage } from '../support/appScreen';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { NO_BUSY, SESSION_ID, createSeededClient, wrapperFor } from '../support/hookHarness';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const LIVE = { status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const SAVE_FAILED = { status: 500, body: JSON.stringify({ code: 'SAVE_FAILED', message: 'text', requestId: 'req-1' }) };

function failure(status: number, code: string, message: string, retryAfter: number | null = null): ApiRequestError {
  return new ApiRequestError(status, code, message, 'req-1', retryAfter);
}

function headerOf(fake: FakeApi, index: number, name: string): string {
  return (fake.requests[index]?.init.headers as Record<string, string>)[name] ?? '';
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('one name for one fact', () => {
  test('REFERENCE_BOARD_ID is defined in exactly one source file', () => {
    const sources = import.meta.glob('../../src/**/*.ts*', { query: '?raw', import: 'default', eager: true });

    const definitions = Object.values(sources).filter((text) => /const REFERENCE_BOARD_ID\b/.test(String(text)));

    expect(definitions).toHaveLength(1);
  });
});

describe('Try again after a deliberate failure', () => {
  test('the failure flag is sent once; the retry keeps the key and the If-Match but not the flag', async () => {
    const fake = createFakeApi([SAVE_FAILED, LIVE, MOVED]);
    vi.stubGlobal('fetch', fake.fetch);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });

    act(() => result.current.move('east', true));
    await waitFor(() => expect(result.current.error?.code).toBe('SAVE_FAILED'));
    await waitFor(() => expect(fake.requests).toHaveLength(2)); // the refetch after SAVE_FAILED
    act(() => result.current.tryAgain());
    await waitFor(() => expect(fake.requests).toHaveLength(3));

    expect(headerOf(fake, 0, 'X-Training-Failure')).toBe('after-write');
    expect(headerOf(fake, 2, 'X-Training-Failure')).toBe('');
    expect(headerOf(fake, 2, 'Idempotency-Key')).toBe(headerOf(fake, 0, 'Idempotency-Key'));
    expect(headerOf(fake, 2, 'If-Match')).toBe('"1"');
  });
});

describe('the wait is its own state', () => {
  test('the compass stays locked after New game while the 30 second wait runs', async () => {
    const tooMany: FakeAnswer = {
      status: 429,
      body: JSON.stringify({ code: 'TOO_MANY_REQUESTS', message: 'm', requestId: 'req-9' }),
      headers: { 'Retry-After': '30' },
    };
    const fake = createFakeApi([START, tooMany, START]);
    vi.stubGlobal('fetch', fake.fetch);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('#error').textContent).toContain('TOO_MANY_REQUESTS'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    await startNewVoyage();
    await waitFor(() => expect(element('#move-status').textContent).toContain('Voyage ready'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('[data-direction="south"]').getAttribute('aria-disabled')).toBe('true');
    expect(element('#hint').getAttribute('aria-disabled')).toBe('true');
  });

  test('the lock holds when the error is no longer passed in, and ends at the deadline', () => {
    vi.useFakeTimers();
    const error = failure(429, 'TOO_MANY_REQUESTS', 'm', 5);
    const first: (ApiRequestError | null)[] = [error];
    const { result, rerender } = renderHook(({ errors }) => useRetryWait(errors), { initialProps: { errors: first } });
    expect(result.current).toBe(true);

    rerender({ errors: [null] });
    act(() => vi.advanceTimersByTime(4999));
    expect(result.current).toBe(true);

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(false);
  });

  test('a Retry-After of 0 still locks for 1 second', () => {
    vi.useFakeTimers();
    const error = failure(429, 'TOO_MANY_REQUESTS', 'm', 0);
    const { result } = renderHook(() => useRetryWait([error]));
    expect(retryWaitSeconds(error)).toBe(1);
    expect(result.current).toBe(true);

    act(() => vi.advanceTimersByTime(1000));

    expect(result.current).toBe(false);
  });

  test('a Retry-After above the cap says the wait is longer than the lock', () => {
    expect(describeError(failure(503, 'STORE_UNAVAILABLE', 'm', 99))).toBe(
      'The harbour records are unavailable. Try again in 30 seconds or more.',
    );
  });
});

describe('unknown codes show the server words, never HTTP 0', () => {
  test('an unknown code shows the server message', () => {
    expect(describeError(failure(418, 'TEAPOT', 'I am a teapot.'))).toBe('I am a teapot.');
  });

  test('an unknown code with no message and a status shows the status', () => {
    expect(describeError(failure(502, 'BAD_GATEWAY', ''))).toBe('Unexpected reply (HTTP 502).');
  });

  test('an unknown code with no message and no status never shows HTTP 0', () => {
    expect(describeError(failure(0, 'ODD', ''))).toBe('Something unexpected happened.');
  });
});

describe('Try again belongs to one request of one session', () => {
  test('forgetting the last request removes Try again and sends nothing', async () => {
    const fake = createFakeApi(['network-failure']);
    vi.stubGlobal('fetch', fake.fetch);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });
    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.canTryAgain).toBe(true));

    act(() => result.current.forgetLastRequest());
    act(() => result.current.tryAgain());

    expect(result.current.canTryAgain).toBe(false);
    expect(fake.requests).toHaveLength(1);
  });

  test('Try again compares the announcement with the state confirmed when it is sent', async () => {
    const treasureTaken = REFERENCE_SESSION_JSON.replace(
      '"position":{"x":0,"y":0},"movesRemaining":6,"score":0,"collected":[]',
      '"position":{"x":2,"y":0},"movesRemaining":4,"score":10,"collected":["t1"]',
    );
    const replay = { status: 200, body: treasureTaken, headers: { ETag: '"2"', 'Idempotent-Replayed': 'true' } };
    const live = { status: 200, body: treasureTaken, headers: { ETag: '"2"' } };
    const fake = createFakeApi(['network-failure', replay, live]);
    vi.stubGlobal('fetch', fake.fetch);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });
    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.canTryAgain).toBe(true));
    // Meanwhile the screen learned that the treasure was already taken.
    client.setQueryData(sessionKey(SESSION_ID), { session: parseSessionEnvelope(JSON.parse(treasureTaken)), etag: '"2"' });

    act(() => result.current.tryAgain());
    await waitFor(() => expect(result.current.announcement).not.toBe(''));

    expect(result.current.announcement).toBe('Moved east to (2,0). 4 moves left.');
  });

  test('contract: a keyed retry with an older If-Match is answered by replay, not by 412', async () => {
    // The backend checks the key before If-Match (Routes.cs: key lookup first, then the version). A key it has seen is replayed.
    const seenKeys = new Set<string>();
    const contractFetch = (_input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
      if (init.method !== 'POST') {
        return Promise.resolve(new Response(MOVED_SESSION_JSON, { status: 200, headers: { ETag: '"2"' } }));
      }
      const key = (init.headers as Record<string, string>)['Idempotency-Key'] ?? '';
      if (seenKeys.size === 0) {
        seenKeys.add(key); // applied on the server, but the answer is lost
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      if (seenKeys.has(key)) {
        const replayHeaders = { ETag: '"2"', 'Idempotent-Replayed': 'true' };
        return Promise.resolve(new Response(MOVED_SESSION_JSON, { status: 200, headers: replayHeaders }));
      }
      return Promise.resolve(new Response(JSON.stringify({ code: 'STALE_VERSION', message: 'm', requestId: 'r' }), { status: 412 }));
    };
    vi.stubGlobal('fetch', contractFetch);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });
    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.canTryAgain).toBe(true));
    client.setQueryData(sessionKey(SESSION_ID), { session: parseSessionEnvelope(JSON.parse(MOVED_SESSION_JSON)), etag: '"2"' });

    act(() => result.current.tryAgain());
    await waitFor(() => expect(result.current.announcement).toBe('Moved east to (1,0). 5 moves left.'));

    expect(result.current.error).toBeNull();
    expect(result.current.canTryAgain).toBe(false);
  });
});
