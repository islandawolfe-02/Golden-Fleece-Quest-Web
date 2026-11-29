// Parent review of step 6, screen level (pre-fix of step 7): focus stays on a clicked button, every move result is
// announced in one polite status line, live regions stay mounted, the moves are a named group, a failed Load
// puts the session id back. Expected texts are literals.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const TREASURE_BODY = JSON.stringify({
  ...JSON.parse(REFERENCE_SESSION_JSON),
  state: { position: { x: 2, y: 0 }, movesRemaining: 4, score: 10, collected: ['t1'], status: 'playing' },
});
const TREASURE = { status: 200, body: TREASURE_BODY, headers: { ETag: '"3"' } };
const WON_BODY = JSON.stringify({
  ...JSON.parse(REFERENCE_SESSION_JSON),
  state: { position: { x: 2, y: 2 }, movesRemaining: 2, score: 10, collected: ['t1'], status: 'won' },
});
const WON = { status: 200, body: WON_BODY, headers: { ETag: '"5"' } };
const ILLEGAL: FakeAnswer = {
  status: 409,
  body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'That way is blocked.', requestId: 'req-4f2a' }),
};
const NOT_FOUND: FakeAnswer = {
  status: 404,
  body: JSON.stringify({ code: 'NOT_FOUND', message: 'No such voyage.', requestId: 'req-8' }),
};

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

async function startVoyage(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('focus stays on the button that was clicked', () => {
  test('after a move the East button still has keyboard focus', async () => {
    renderApp([START, MOVED]);
    const user = userEvent.setup();
    await startVoyage(user);

    await user.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(document.activeElement).toBe(element('[data-direction="east"]'));
  });

  test('a busy or unavailable button is aria-disabled, not disabled, and a click on it sends nothing', async () => {
    const fake = renderApp([]);

    const south = element('[data-direction="south"]');
    fireEvent.click(south);
    fireEvent.click(element('#hint'));

    expect(south.getAttribute('aria-disabled')).toBe('true');
    expect(south.hasAttribute('disabled')).toBe(false);
    expect(element('#hint').getAttribute('aria-disabled')).toBe('true');
    expect(element('#hint').hasAttribute('disabled')).toBe(false);
    expect(fake.requests).toHaveLength(0);
  });
});

describe('every result is announced in one polite status line', () => {
  test('New game says where the voyage starts', async () => {
    renderApp([START]);

    await startVoyage(userEvent.setup());

    expect(element('#move-status').getAttribute('role')).toBe('status');
    expect(element('#move-status').textContent).toBe('Voyage ready at (0,0). 6 moves left.');
  });

  test('a move says where the ship is and how many moves are left', async () => {
    renderApp([START, MOVED]);
    const user = userEvent.setup();
    await startVoyage(user);

    await user.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#move-status').textContent).toBe('Moved east to (1,0). 5 moves left.');
  });

  test('a move onto a treasure says Treasure collected', async () => {
    renderApp([START, TREASURE]);
    const user = userEvent.setup();
    await startVoyage(user);

    await user.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#move-status').textContent).toBe('Moved east to (2,0). Treasure collected. 4 moves left.');
  });

  test('the winning move says the Fleece is won with score 10', async () => {
    renderApp([START, WON]);
    const user = userEvent.setup();
    await startVoyage(user);

    await user.click(element('[data-direction="south"]'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#move-status').textContent).toBe('The Golden Fleece is won, with score 10.');
  });

  test('a rejected move leaves the status line empty: the alert in #error says the reason once', async () => {
    renderApp([START, ILLEGAL]);
    const user = userEvent.setup();
    await startVoyage(user);

    await user.click(element('[data-direction="south"]'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#move-status').textContent).toBe('');
    expect(element('#error').textContent).toContain('That way is blocked.');
  });

  test('the status text is not inside any data-field', async () => {
    renderApp([START]);
    await startVoyage(userEvent.setup());

    expect(document.querySelector('[data-field] #move-status')).toBeNull();
    expect(element('[data-field="status"]').textContent).toBe('playing');
  });
});

describe('live regions and groups', () => {
  test('#hint-result is a polite live region, always mounted and empty before advice', () => {
    renderApp([]);

    expect(element('#hint-result').getAttribute('aria-live')).toBe('polite');
    expect(element('#hint-result').hidden).toBe(false);
    expect(element('#hint-result').textContent).toBe('');
  });

  test('#error and the status line stay mounted and empty until there is something to say', () => {
    renderApp([]);

    expect(element('#error').hidden).toBe(false);
    expect(element('#error').textContent).toBe('');
    expect(element('#error').getAttribute('role')).toBe('alert');
    expect(element('#move-status').hidden).toBe(false);
    expect(element('#move-status').textContent).toBe('');
  });

  test('the four moves are a group named Moves', () => {
    renderApp([]);

    expect(screen.getByRole('group', { name: 'Moves' })).toBeTruthy();
  });
});

describe('a failed Load session', () => {
  test('puts the active session id back in the box', async () => {
    renderApp([START, NOT_FOUND]);
    const user = userEvent.setup();
    await startVoyage(user);
    const box = element('#session-id') as HTMLInputElement;
    await user.clear(box);
    await user.type(box, 'other-voyage');

    await user.click(element('#load-session'));
    await waitFor(() => expect(element('#error').textContent).toContain('NOT_FOUND'));

    expect(box.value).toBe(SESSION_ID);
  });
});
