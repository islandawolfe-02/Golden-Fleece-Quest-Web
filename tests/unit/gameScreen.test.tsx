// Step 6: the minimal UI keeps every id the supplied checker uses (plan 2.1, 2.2, 4.3).
// Expected texts are literals from the plan: the checker compares them exactly.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_BOARD_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const WON_BODY = JSON.stringify({
  ...JSON.parse(REFERENCE_SESSION_JSON),
  state: { position: { x: 2, y: 2 }, movesRemaining: 2, score: 10, collected: ['t1'], status: 'won' },
});
const WON = { status: 200, body: WON_BODY, headers: { ETag: '"5"' } };
const ILLEGAL: FakeAnswer = {
  status: 409,
  body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'That way is blocked.', requestId: 'req-4f2a' }),
};
const adviceAnswer = (source: string): FakeAnswer => ({
  status: 200,
  body: JSON.stringify({
    hint: { action: { type: 'move', direction: 'east' }, explanation: 'Head east to the treasure.' },
    source,
    requestId: 'req-9',
  }),
});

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

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('the supplied ids and attributes', () => {
  test('exactly one element per data-field', () => {
    renderApp([]);

    for (const name of ['position', 'movesRemaining', 'score', 'collected', 'status']) {
      expect(document.querySelectorAll(`[data-field="${name}"]`)).toHaveLength(1);
    }
  });

  test('the page has a grid with cells before any voyage, and the four compass buttons in order', () => {
    renderApp([]);

    expect(element('#board').getAttribute('role')).toBe('grid');
    expect(document.querySelectorAll('.cell').length).toBeGreaterThan(0);
    const directions = [...document.querySelectorAll('[data-direction]')].map((button) => button.getAttribute('data-direction'));
    expect(directions).toEqual(['north', 'west', 'east', 'south']);
  });

  test('data fields show exactly (0,0), 6, 0, none, playing after New game', async () => {
    renderApp([START]);

    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(field('position')).toBe('(0,0)'));

    expect([field('position'), field('movesRemaining'), field('score'), field('collected'), field('status')]).toEqual([
      '(0,0)', '6', '0', 'none', 'playing',
    ]);
    expect((element('#session-id') as HTMLInputElement).value).toBe('a1b2c3d4e5f60718293a4b5c6d7e8f90');
  });
});

describe('reference mode', () => {
  test('?boardId=reference starts the reference board', async () => {
    window.history.pushState({}, '', '/?boardId=reference');
    // The first request is the chart preview (GET /api/boards/reference, step 7); the second starts the voyage.
    const fake = renderApp([{ status: 200, body: REFERENCE_BOARD_JSON }, START]);

    await userEvent.setup().click(element('#new-game'));

    await waitFor(() => expect(fake.requests).toHaveLength(2));
    expect(fake.requests[1]?.init.body).toBe('{"boardId":"reference"}');
  });

  test('without the parameter New game starts the random board', async () => {
    const fake = renderApp([START]);

    await userEvent.setup().click(element('#new-game'));

    await waitFor(() => expect(fake.requests).toHaveLength(1));
    expect(fake.requests[0]?.init.body).toBe('{"boardId":"random-7x7"}');
  });
});

describe('what the checker reads after a click', () => {
  test('busy shows before the click handler returns and hides only after the new position is rendered', async () => {
    renderApp([START, MOVED]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    fireEvent.click(element('[data-direction="east"]'));
    expect(element('#busy').hidden).toBe(false);
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(field('position')).toBe('(1,0)');
    expect(field('movesRemaining')).toBe('5');
  });

  test('error holds ILLEGAL_ACTION and request <id> as text, and the display is unchanged', async () => {
    renderApp([START, ILLEGAL]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    fireEvent.click(element('[data-direction="south"]'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#error').textContent).toContain('ILLEGAL_ACTION');
    expect(element('#error').textContent).toContain('request req-4f2a');
    expect(field('position')).toBe('(0,0)');
  });

  test('hint text holds (model) for a model answer and the result is shown only after busy ends', async () => {
    renderApp([START, adviceAnswer('model')]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    fireEvent.click(element('#hint'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#hint-result').hidden).toBe(false);
    expect(element('#hint-result').textContent).toBe('The seer (model) says east: Head east to the treasure.');
    expect(field('position')).toBe('(0,0)');
  });

  test('hint text holds (fallback) for a fallback answer', async () => {
    renderApp([START, adviceAnswer('fallback')]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    fireEvent.click(element('#hint'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#hint-result').textContent).toBe('The seer is unsure (fallback): east, Head east to the treasure.');
  });
});

describe('busy after a hint', () => {
  test('busy stays on for the first move after a hint, until the new position is rendered', async () => {
    // Found by the supplied checker: clearing the advice must not end busy (it made the checker read a stale position).
    renderApp([START, adviceAnswer('model'), MOVED]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    fireEvent.click(element('#hint'));
    await waitFor(() => expect(element('#hint-result').hidden).toBe(false));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    fireEvent.click(element('[data-direction="east"]'));
    expect(element('#busy').hidden).toBe(false);
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(field('position')).toBe('(1,0)');
  });
});

describe('after a win', () => {
  test('controls stay present and Load session works after a win', async () => {
    const fake = renderApp([WON, WON]);
    const user = userEvent.setup();
    await user.click(element('#new-game'));
    await waitFor(() => expect(field('status')).toBe('won'));

    await user.click(element('#load-session'));
    await waitFor(() => expect(fake.requests).toHaveLength(2));

    expect(fake.requests[1]?.init.method).toBe('GET');
    expect([field('position'), field('score'), field('status')]).toEqual(['(2,2)', '10', 'won']);
    expect(element('#new-game')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Load session' })).toBeTruthy();
  });
});
