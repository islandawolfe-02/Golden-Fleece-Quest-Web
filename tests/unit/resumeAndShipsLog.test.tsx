// Step 15 (plan row 15): the page remembers the active session id and a ship's log per session in localStorage, and
// resumes after a reload (criterion 3 on the page side). The server stays the authority: the log is display history.
// Expected values are literals from the plan (section 3.5) and the API fixtures.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { appendCapped, loadShipLog, MAXIMUM_LOG_ENTRIES, shipLogKey, type ShipLogEntry } from '../../src/game/shipLog';
import { SESSION_STORAGE_KEY } from '../../src/game/storage';
import { resumeSavedVoyage, startNewVoyage } from '../support/appScreen';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const OTHER_ID = 'b2c3d4e5f60718293a4b5c6d7e8f90a1';
const START: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const OTHER_START: FakeAnswer = {
  status: 201,
  body: REFERENCE_SESSION_JSON.replaceAll(SESSION_ID, OTHER_ID),
  headers: { ETag: '"1"' },
};
const MOVED: FakeAnswer = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const ILLEGAL: FakeAnswer = {
  status: 409,
  body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'That way is blocked.', requestId: 'req-4f2a' }),
};
const NOT_FOUND: FakeAnswer = {
  status: 404,
  body: JSON.stringify({ code: 'NOT_FOUND', message: 'No such session.', requestId: 'req-404' }),
};
const SAVED_ENTRY: ShipLogEntry = { day: 1, direction: 'east', text: 'Moved east to (1,0). 5 moves left.', requestId: null };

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

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

const logLines = (): string[] => [...document.querySelectorAll('.ships-log li')].map((line) => line.textContent ?? '');

async function openVoyage(): Promise<void> {
  await startNewVoyage();
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
}

async function moveAndSettle(direction: string): Promise<void> {
  fireEvent.click(element(`[data-direction="${direction}"]`));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the stored session id', () => {
  test('the active session id is stored in localStorage after New game', async () => {
    renderApp([START]);

    await openVoyage();

    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(SESSION_ID);
  });

  test('Resume after reload shows the same saved fields', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);

    const fake = renderApp([MOVED]);
    await resumeSavedVoyage();

    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
    expect(element('[data-field="movesRemaining"]').textContent).toBe('5');
    expect(element('[data-field="status"]').textContent).toBe('playing');
    expect((element('#session-id') as HTMLInputElement).value).toBe(SESSION_ID);
    expect(fake.requests[0]?.path).toBe(`/api/sessions/${SESSION_ID}`);
    expect(fake.requests[0]?.init.method ?? 'GET').toBe('GET');
  });

  test('an unknown stored id is forgotten with a clear message', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);

    renderApp([NOT_FOUND]);
    await resumeSavedVoyage();

    await waitFor(() => expect(element('.resume-note').textContent).toContain('was forgotten'));
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(element('#error').textContent).toBe(''); // the note alone: no second message (step 16 pre-fix 2)
    expect((element('#session-id') as HTMLInputElement).value).toBe('');
  });

  test('New game creates a new session and leaves the old one stored on the server', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    const fake = renderApp([MOVED, OTHER_START]);
    await resumeSavedVoyage();
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));

    await openVoyage();

    expect(fake.requests.map((request) => request.init.method ?? 'GET')).toEqual(['GET', 'POST']);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(OTHER_ID);
  });
});

describe('the ship\'s log', () => {
  test('the log gets one entry per accepted or rejected move', async () => {
    // start, east (accepted), south into the rock (rejected). Replays are covered in step16Prefix2.test.tsx.
    renderApp([START, MOVED, ILLEGAL]);
    await openVoyage();

    await moveAndSettle('east');
    await moveAndSettle('south');
    expect(logLines()).toEqual(['Day 1: The Argo rows east past the Clashing Rocks.', 'Day 1: The Argo turns back. That way is blocked. ref req-4f2a']);
  });

  test('the polite status line gives the facts and the log tells the same move as a story', async () => {
    renderApp([START, MOVED]);
    await openVoyage();

    await moveAndSettle('east');

    expect(element('#move-status').textContent).toBe('Moved east to (1,0). 5 moves left.');
    expect(logLines()[0]).toBe('Day 1: The Argo rows east past the Clashing Rocks.');
  });

  test('log is capped at 50, keeping the newest', () => {
    let entries: ShipLogEntry[] = [];
    for (let day = 1; day <= MAXIMUM_LOG_ENTRIES + 1; day += 1) {
      entries = appendCapped(entries, { ...SAVED_ENTRY, day });
    }

    expect(entries).toHaveLength(50);
    expect(entries[0]?.day).toBe(2);
    expect(entries[49]?.day).toBe(51);
  });

  test('reload restores the log for the same session id, followed by the resume line', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    localStorage.setItem(shipLogKey(SESSION_ID), JSON.stringify([SAVED_ENTRY]));

    renderApp([MOVED]);
    await resumeSavedVoyage();

    await waitFor(() => expect(logLines()).toEqual(['Day 1: Moved east to (1,0). 5 moves left.'])); // the saved text is shown as it was saved
    expect(element('.log-resumed').textContent).toBe('Voyage resumed at day 1');
  });

  test('a different session id shows an empty log', async () => {
    localStorage.setItem(shipLogKey(SESSION_ID), JSON.stringify([SAVED_ENTRY]));
    renderApp([OTHER_START]);

    await openVoyage();

    expect(logLines()).toEqual([]);
  });

  test('New game removes the old session\'s saved log', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    localStorage.setItem(shipLogKey(SESSION_ID), JSON.stringify([SAVED_ENTRY]));
    renderApp([MOVED, OTHER_START]);
    await resumeSavedVoyage();
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));

    await openVoyage();

    expect(localStorage.getItem(shipLogKey(SESSION_ID))).toBeNull();
  });

  test('a corrupt saved value gives an empty log, not a crash', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    localStorage.setItem(shipLogKey(SESSION_ID), 'this is {not json');

    renderApp([MOVED]);
    await resumeSavedVoyage();

    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
    expect(logLines()).toEqual([]);
    expect(loadShipLog(SESSION_ID)).toEqual([]);
    localStorage.setItem(shipLogKey(SESSION_ID), '{"day":1}'); // valid JSON, wrong shape
    expect(loadShipLog(SESSION_ID)).toEqual([]);
  });
});
