// Step 10 (plan row 10): Ask the seer, at screen level. The advice is shown and never written into the session.
// Hint answers are literals from api-endpoints.md (POST /api/sessions/{id}/hint).
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { sessionKey } from '../../src/api/queryKeys';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const DATA_FIELDS = ['position', 'movesRemaining', 'score', 'collected', 'status'];

function hintAnswer(hint: unknown, source: string): FakeAnswer {
  return { status: 200, body: JSON.stringify({ hint, source, requestId: 'req-5' }) };
}

const EAST_HINT = { action: { type: 'move', direction: 'east' }, explanation: 'Head east to the treasure.' };

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

function readouts(): string[] {
  return DATA_FIELDS.map((name) => document.querySelector(`[data-field="${name}"]`)?.textContent ?? 'missing');
}

/** New game, then one click on the seer whose answer is `answer`; waits until busy ends. Returns the fake and the cache. */
async function startAndAsk(answer: FakeAnswer): Promise<{ fake: FakeApi; client: QueryClient }> {
  const fake = createFakeApi([START, answer]);
  vi.stubGlobal('fetch', fake.fetch);
  const client = createQueryClient();
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  await user.click(element('#hint'));
  await waitFor(() => expect(fake.requests).toHaveLength(2));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  return { fake, client };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the seer panel', () => {
  test('the hint button reads Ask the seer and sits in a labelled region', async () => {
    const fake = createFakeApi([]);
    vi.stubGlobal('fetch', fake.fetch);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <App />
      </QueryClientProvider>,
    );

    expect(element('#hint').textContent).toBe('Ask the seer');
    expect(element('#hint').closest('section')?.getAttribute('aria-label')).toBe('Ask the seer');
  });
});

describe('advice from the seer', () => {
  test('success advice shows (model) and the direction', async () => {
    await startAndAsk(hintAnswer(EAST_HINT, 'model'));

    expect(element('#hint-result').textContent).toBe('The seer (model) says east: Head east to the treasure.');
  });

  test('fallback advice shows (fallback) and says the seer is unsure', async () => {
    await startAndAsk(hintAnswer(EAST_HINT, 'fallback'));

    expect(element('#hint-result').textContent).toBe('The seer is unsure (fallback): east, Head east to the treasure.');
  });

  test('hint null shows no permitted move', async () => {
    await startAndAsk(hintAnswer(null, 'fallback'));

    expect(element('#hint-result').textContent).toBe('The seer (fallback) sees no permitted move.');
  });

  test('the hint request is a POST to the hint route of the active session with an empty body', async () => {
    const { fake } = await startAndAsk(hintAnswer(EAST_HINT, 'model'));

    expect(fake.requests[1]?.path).toBe(`/api/sessions/${SESSION_ID}/hint`);
    expect(fake.requests[1]?.init.method).toBe('POST');
    expect(fake.requests[1]?.init.body).toBe('{}');
  });
});

describe('the seer never changes the voyage', () => {
  test('503 HINT_UNAVAILABLE leaves the voyage untouched and the controls usable', async () => {
    const unavailable = {
      status: 503,
      body: JSON.stringify({ code: 'HINT_UNAVAILABLE', message: 'm', requestId: 'req-77' }),
    };
    const { client } = await startAndAsk(unavailable);

    expect(element('#error').textContent).toBe('The seer cannot be reached. Your voyage is unaffected. HINT_UNAVAILABLE, request req-77');
    expect(readouts()).toEqual(['(0,0)', '6', '0', 'none', 'playing']);
    expect(element('[data-direction="east"]').getAttribute('aria-disabled')).toBe('false');
    expect(element('#hint').getAttribute('aria-disabled')).toBe('false');
    expect(document.querySelector('#try-again')).toBeNull();
    expect(client.getQueryData(sessionKey(SESSION_ID))).toBeDefined();
  });

  test('state before and after a hint is identical (readouts and the cached session)', async () => {
    const fake = createFakeApi([START, hintAnswer(EAST_HINT, 'model')]);
    vi.stubGlobal('fetch', fake.fetch);
    const client = createQueryClient();
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    const readoutsBefore = readouts();
    const cacheBefore = structuredClone(client.getQueryData(sessionKey(SESSION_ID)));

    await user.click(element('#hint'));
    await waitFor(() => expect(element('#hint-result').textContent).toContain('(model)'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(readouts()).toEqual(readoutsBefore);
    expect(client.getQueryData(sessionKey(SESSION_ID))).toEqual(cacheBefore);
  });
});
