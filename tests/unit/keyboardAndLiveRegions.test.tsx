// Step 11 (plan row 11): the arrow keys sail, typing is left alone, focus order and focus return, and the polite line.
// The ship's log is built in step 15; its words must come from src/game/announce.ts, the source of the status line.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { describeMove } from '../../src/game/announce';
import { createQueryClient } from '../../src/game/queryClient';
import { parseSessionEnvelope } from '../../src/api/parse';
import { startNewVoyage } from '../support/appScreen';
import { createFakeApi, createSecureFake, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

function renderApp(answers: FakeAnswer[]): FakeApi {
  const fake = createFakeApi(answers);
  vi.stubGlobal('fetch', fake.fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  return fake;
}

/** New game, and wait until the voyage is on screen and busy has ended. */
async function startVoyage(answers: FakeAnswer[]): Promise<FakeApi> {
  const fake = renderApp([START, ...answers]);
  await userEvent.setup().click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  await waitFor(() => expect(document.querySelector('.title-screen')).toBeNull(), { timeout: 3000 }); // the title lifts away first
  return fake;
}

/** A short name for the focused element, for comparing Tab order. */
function focusedName(): string {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) {
    return 'none';
  }
  return active.dataset['direction'] ?? (active.id !== '' ? active.id : active.tagName.toLowerCase());
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const SETTLE_MS = 50;

describe('arrow keys sail', () => {
  test('an arrow key sends exactly one move', async () => {
    const fake = await startVoyage([MOVED]);

    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));

    expect(fake.requests).toHaveLength(2);
    expect(fake.requests[1]?.init.body).toBe('{"type":"move","direction":"east"}');
  });

  test.each([
    ['ArrowUp', 'north'],
    ['ArrowLeft', 'west'],
    ['ArrowRight', 'east'],
    ['ArrowDown', 'south'],
  ])('%s sails %s', async (key, direction) => {
    const fake = await startVoyage([MOVED]);

    fireEvent.keyDown(document.body, { key });
    await waitFor(() => expect(fake.requests).toHaveLength(2));

    expect(fake.requests[1]?.init.body).toBe(`{"type":"move","direction":"${direction}"}`);
  });

  test('arrow keys are ignored while typing in #session-id', async () => {
    const fake = await startVoyage([MOVED]);
    const box = element('#session-id');
    box.focus();

    const wasNotCancelled = fireEvent.keyDown(box, { key: 'ArrowLeft' });

    expect(fake.requests).toHaveLength(1);
    expect(wasNotCancelled).toBe(true); // the caret still moves in the box
  });

  test.each([
    ['Enter', {}],
    ['a', {}],
    ['ArrowLeft', { altKey: true }], // browser Back
    ['ArrowRight', { ctrlKey: true }],
    ['ArrowRight', { metaKey: true }],
    ['ArrowRight', { shiftKey: true }],
  ])('%s with %j sends nothing', async (key, modifiers) => {
    const fake = await startVoyage([MOVED]);

    fireEvent.keyDown(document.body, { key, ...modifiers });

    expect(fake.requests).toHaveLength(1);
  });

  test('an arrow key before a voyage sends nothing', () => {
    const fake = renderApp([]);

    fireEvent.keyDown(document.body, { key: 'ArrowRight' });

    expect(fake.requests).toHaveLength(0);
  });

  test('holding a key does not send while busy', async () => {
    // The move answer is held back, so the app is busy while the second key press arrives.
    const requests: { path: string; body: unknown }[] = [];
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const server = createSecureFake(async (path) => {
      requests.push({ path, body: undefined });
      if (requests.length === 1) {
        return START;
      }
      await held;
      return MOVED;
    });
    vi.stubGlobal('fetch', server.fetch);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    await waitFor(() => expect(element('#busy').hidden).toBe(false));
    await waitFor(() => expect(requests).toHaveLength(2)); // encrypting the first move takes a moment
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    // A request that wrongly slipped through would need encrypting too; this short settle lets it show up.
    await act(async () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS)));

    expect(requests).toHaveLength(2);
    release();
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
  });
});

describe('the polite status line and the log say the same words', () => {
  test('after an arrow key the status line holds the words of describeMove', async () => {
    await startVoyage([MOVED]);
    const before = parseSessionEnvelope(JSON.parse(REFERENCE_SESSION_JSON)).state;
    const after = parseSessionEnvelope(JSON.parse(MOVED_SESSION_JSON)).state;

    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    await waitFor(() => expect(element('#move-status').textContent).toBe('Moved east to (1,0). 5 moves left.'));

    expect(element('#move-status').textContent).toBe(describeMove('east', before, after));
  });
});

describe('Tab order and focus', () => {
  test('the first Tab stops are the menu and Reset, then the compass, then the seer', async () => {
    await startVoyage([]);
    element('[data-direction="north"]').blur();
    const user = userEvent.setup();
    const stops: string[] = [];

    // jsdom does not skip an inert drawer the way a browser does, so its four controls are left out of the list.
    const insideClosedDrawer = ['papers-close', 'session-id', 'load-session', 'fail-next'];
    for (let count = 0; count < 11; count += 1) {
      await user.tab();
      stops.push(focusedName());
    }

    expect(stops.filter((name) => !insideClosedDrawer.includes(name)).slice(0, 7)).toEqual(['papers-toggle', 'reset-voyage', 'north', 'west', 'east', 'south', 'hint']);
  });

  test('focus returns to the compass after Reset starts a new voyage', async () => {
    await startVoyage([START]);

    await startNewVoyage();
    await waitFor(() => expect(element('#move-status').textContent).toContain('Voyage ready'));

    expect(focusedName()).toBe('north');
  });

  test('each compass button names its arrow key, and the page says the arrow keys sail', () => {
    renderApp([]);

    expect(element('[data-direction="north"]').getAttribute('aria-keyshortcuts')).toBe('ArrowUp');
    expect(element('[data-direction="west"]').getAttribute('aria-keyshortcuts')).toBe('ArrowLeft');
    expect(element('[data-direction="east"]').getAttribute('aria-keyshortcuts')).toBe('ArrowRight');
    expect(element('[data-direction="south"]').getAttribute('aria-keyshortcuts')).toBe('ArrowDown');
    expect(document.body.textContent).toContain('Arrow keys sail');
  });
});
