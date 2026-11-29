// Step 9 at screen level: what the player sees for each error, what the app does next (refetch, wait, Try again),
// and that the notice always holds the code and the request id. Expected texts are literals from plan 3.4.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const LIVE_START = { status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const WON_BODY = JSON.stringify({
  ...JSON.parse(REFERENCE_SESSION_JSON),
  state: { position: { x: 2, y: 2 }, movesRemaining: 2, score: 10, collected: ['t1'], status: 'won' },
});

function problem(status: number, code: string, headers: Record<string, string> = {}): FakeAnswer {
  return { status, body: JSON.stringify({ code, message: 'server text', requestId: 'req-77' }), headers };
}

function renderApp(answers: (FakeAnswer | 'network-failure')[]): FakeApi {
  const fake = createFakeApi(answers);
  vi.stubGlobal('fetch', fake.fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  return fake;
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

function field(name: string): string {
  return element(`[data-field="${name}"]`).textContent ?? '';
}

function keyOf(fake: FakeApi, index: number): string {
  return (fake.requests[index]?.init.headers as Record<string, string>)['Idempotency-Key'] ?? '';
}

/** New game, then one East click whose answer is the first of `answers`; waits until the error is on screen and busy ended. */
async function startAndMoveEast(answers: (FakeAnswer | 'network-failure')[]): Promise<FakeApi> {
  const fake = renderApp([START, ...answers]);
  await userEvent.setup().click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  fireEvent.click(element('[data-direction="east"]'));
  await waitFor(() => expect(element('#error').textContent).not.toBe(''));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  return fake;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.pushState({}, '', '/');
});

describe('the notice always shows the code and the request id', () => {
  test.each([
    [problem(409, 'ILLEGAL_ACTION'), 'That way is blocked. ILLEGAL_ACTION, request req-77'],
    [problem(409, 'GAME_COMPLETE'), 'This voyage is over. Sail again. GAME_COMPLETE, request req-77'],
    [problem(412, 'STALE_VERSION'), 'This voyage changed in another tab. Reload it to continue. STALE_VERSION, request req-77'],
    [problem(500, 'INTERNAL_ERROR'), 'The harbour is in trouble. Nothing was changed. INTERNAL_ERROR, request req-77'],
    [problem(418, 'TEAPOT'), 'server text TEAPOT, request req-77'],
  ])('%#', async (answer, expected) => {
    await startAndMoveEast([answer, LIVE_START]);

    expect(element('#error').textContent).toBe(expected);
  });

  test('the request id in the notice is the one in the X-Request-Id header when the body has none', async () => {
    const htmlPage: FakeAnswer = { status: 502, body: '<html>bad gateway</html>', headers: { 'X-Request-Id': 'req-hdr-9' } };

    await startAndMoveEast([htmlPage]);

    expect(element('#error').textContent).toBe('Unexpected reply (HTTP 502). HTTP_ERROR, request req-hdr-9');
  });

  test('an error with no request id still shows the code', async () => {
    const noId: FakeAnswer = { status: 409, body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'x' }) };

    await startAndMoveEast([noId]);

    expect(element('#error').textContent).toBe('That way is blocked. ILLEGAL_ACTION');
  });
});

describe('429 and 503 STORE_UNAVAILABLE', () => {
  test('429 says the wait and locks the compass and the seer, and sends no second request', async () => {
    const fake = await startAndMoveEast([problem(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '5' })]);

    expect(element('#error').textContent).toBe('The seas are busy. Try again in 5 seconds. TOO_MANY_REQUESTS, request req-77');
    expect(element('[data-direction="south"]').getAttribute('aria-disabled')).toBe('true');
    expect(element('#hint').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(element('[data-direction="south"]'));
    expect(fake.requests).toHaveLength(2);
  });

  test('429 with no Retry-After header waits the default 2 seconds', async () => {
    await startAndMoveEast([problem(429, 'TOO_MANY_REQUESTS')]);

    expect(element('#error').textContent).toContain('Try again in 2 seconds.');
  });

  test('503 STORE_UNAVAILABLE Try again keeps the same Idempotency-Key', async () => {
    const fake = await startAndMoveEast([problem(503, 'STORE_UNAVAILABLE', { 'Retry-After': '1' }), MOVED]);
    // The lock lasts at least 1 second (Retry-After 1 here), so this one wait is real time.
    await waitFor(() => expect(element('#try-again').getAttribute('aria-disabled')).toBe('false'), { timeout: 3000 });

    fireEvent.click(element('#try-again'));
    await waitFor(() => expect(field('position')).toBe('(1,0)'));

    expect(keyOf(fake, 2)).toBe(keyOf(fake, 1));
    expect(element('#error').textContent).toBe('');
  });

  test('Try again is locked while the wait runs', async () => {
    const fake = await startAndMoveEast([problem(503, 'STORE_UNAVAILABLE', { 'Retry-After': '30' })]);

    fireEvent.click(element('#try-again'));

    expect(element('#try-again').getAttribute('aria-disabled')).toBe('true');
    expect(fake.requests).toHaveLength(2);
  });
});

describe('what happens after a failed save or an unknown result', () => {
  test('SAVE_FAILED refetches the session and says the position is unchanged', async () => {
    const fake = await startAndMoveEast([problem(500, 'SAVE_FAILED'), LIVE_START]);

    expect(fake.requests[2]?.path).toBe(`/api/sessions/${SESSION_ID}`);
    expect(fake.requests[2]?.init.method ?? 'GET').toBe('GET');
    expect(element('#error').textContent).toBe(
      'The voyage could not be saved. Your position is unchanged. SAVE_FAILED, request req-77',
    );
    expect(field('position')).toBe('(0,0)');
  });

  test('SAVE_FAILED Try again re-sends the same key and the same If-Match', async () => {
    const fake = await startAndMoveEast([problem(500, 'SAVE_FAILED'), LIVE_START, MOVED]);

    fireEvent.click(element('#try-again'));
    await waitFor(() => expect(field('position')).toBe('(1,0)'));

    expect(keyOf(fake, 3)).toBe(keyOf(fake, 1));
    expect((fake.requests[3]?.init.headers as Record<string, string>)['If-Match']).toBe('"1"');
  });

  test('INTERNAL_ERROR refetches, offers no Try again, and the next click gets a new key', async () => {
    const fake = await startAndMoveEast([problem(500, 'INTERNAL_ERROR'), LIVE_START, MOVED]);
    expect(document.querySelector('#try-again')).toBeNull();

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(field('position')).toBe('(1,0)'));

    expect(fake.requests[2]?.path).toBe(`/api/sessions/${SESSION_ID}`);
    expect(keyOf(fake, 3)).not.toBe(keyOf(fake, 1));
  });

  test('a lost answer says the move may not be saved, and Try again re-sends the same key', async () => {
    const fake = await startAndMoveEast(['network-failure', MOVED]);
    expect(element('#error').textContent).toBe('No answer from the harbour. Not sure the move was saved. NETWORK_ERROR');

    fireEvent.click(element('#try-again'));
    await waitFor(() => expect(field('position')).toBe('(1,0)'));

    expect(keyOf(fake, 2)).toBe(keyOf(fake, 1));
  });

  test('a rejected move (409 ILLEGAL_ACTION) offers no Try again', async () => {
    await startAndMoveEast([problem(409, 'ILLEGAL_ACTION')]);

    expect(document.querySelector('#try-again')).toBeNull();
  });

  test('GAME_COMPLETE refetches the session and shows the finished voyage', async () => {
    const won: FakeAnswer = { status: 200, body: WON_BODY, headers: { ETag: '"5"' } };

    const fake = await startAndMoveEast([problem(409, 'GAME_COMPLETE'), won]);
    await waitFor(() => expect(field('status')).toBe('won'));

    expect(fake.requests[2]?.path).toBe(`/api/sessions/${SESSION_ID}`);
    expect(element('[data-direction="east"]').getAttribute('aria-disabled')).toBe('true');
  });

  test('412 refetches the session and does not replay the move', async () => {
    const fake = await startAndMoveEast([problem(412, 'STALE_VERSION'), MOVED]);

    expect(fake.requests).toHaveLength(3);
    expect(fake.requests[2]?.path).toBe(`/api/sessions/${SESSION_ID}`);
    expect(field('position')).toBe('(1,0)');
  });
});

describe('bugs of ours', () => {
  test('a 422 shows the sail-again text and writes the code and request id to the console', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await startAndMoveEast([problem(422, 'IDEMPOTENCY_KEY_REUSED')]);

    expect(element('#error').textContent).toBe(
      'Something went wrong in the app. Please sail again. IDEMPOTENCY_KEY_REUSED, request req-77',
    );
    expect(consoleError).toHaveBeenCalledWith('App bug: the server refused our request.', 'IDEMPOTENCY_KEY_REUSED', 'req-77');
  });

  test('a rejected move that is not a bug writes nothing to the console', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await startAndMoveEast([problem(409, 'ILLEGAL_ACTION')]);

    expect(consoleError).not.toHaveBeenCalled();
  });
});

describe('a failed Load session', () => {
  test('404 says there is no voyage with that id', async () => {
    renderApp([problem(404, 'NOT_FOUND')]);
    const user = userEvent.setup();
    await user.type(element('#session-id'), 'other-voyage');

    await user.click(element('#load-session'));
    await waitFor(() => expect(element('#error').textContent).not.toBe(''));

    expect(element('#error').textContent).toBe('No voyage with that id. NOT_FOUND, request req-77');
  });
});
