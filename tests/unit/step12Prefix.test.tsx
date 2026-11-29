// Step 12 pre-fix: a held arrow key is one move, and the harbour puts the session controls first in the Tab order.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
// Tab stops checked once a voyage is open: the menu, Reset, the 4 compass buttons and the seer.
const TAB_STOPS_TO_CHECK = 11;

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

function focusedName(): string {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) {
    return 'none';
  }
  return active.dataset['direction'] ?? (active.id !== '' ? active.id : active.tagName.toLowerCase());
}

async function tabStops(count: number): Promise<string[]> {
  const user = userEvent.setup();
  const stops: string[] = [];
  for (let index = 0; index < count; index += 1) {
    await user.tab();
    stops.push(focusedName());
  }
  return stops;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a held arrow key is one move', () => {
  test('a repeat event sends nothing, even after the first move has settled', async () => {
    const fake = renderApp([START, MOVED]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    await act(async () => {}); // let a (wrong) send reach the fake fetch before counting

    expect(fake.requests).toHaveLength(2);
  });

  test('a repeat event still keeps the page from scrolling', async () => {
    renderApp([START]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    const wasNotCancelled = fireEvent.keyDown(document.body, { key: 'ArrowDown', repeat: true });

    expect(wasNotCancelled).toBe(false);
  });
});

describe('Tab order by phase', () => {
  test('on the title the first stop is Play', async () => {
    renderApp([]);

    const stops = await tabStops(1);

    expect(stops).toEqual(['new-game']);
  });

  test('once a voyage opens the order is the menu, Reset, the compass, then the seer', async () => {
    renderApp([START]);
    await userEvent.setup().click(element('#new-game'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    await waitFor(() => expect(document.querySelector('.title-screen')).toBeNull(), { timeout: 3000 }); // the title lifts away first
    element('[data-direction="north"]').blur();

    const stops = await tabStops(TAB_STOPS_TO_CHECK);

    // jsdom does not skip an inert drawer the way a browser does, so its four controls are left out of the list.
    const insideClosedDrawer = ['papers-close', 'session-id', 'load-session', 'fail-next'];
    expect(stops.filter((name) => !insideClosedDrawer.includes(name)).slice(0, 7)).toEqual(['papers-toggle', 'reset-voyage', 'north', 'west', 'east', 'south', 'hint']);
  });

  test('every supplied id stays mounted on the title screen', () => {
    renderApp([]);

    const ids = ['#new-game', '#session-id', '#load-session', '#board', '#hint', '#hint-result', '#busy', '#error', '#fail-next'];
    for (const id of ids) {
      expect(document.querySelector(id), id).not.toBeNull();
    }
    expect(document.querySelectorAll('[data-direction]')).toHaveLength(4);
  });
});
