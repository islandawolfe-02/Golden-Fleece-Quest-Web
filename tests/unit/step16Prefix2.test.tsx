// Step 16 pre-fix 2 (the parent's review of row 15): the ship's log and the saved voyage id, eight review items.
// Expected values are literals from the plan (3.4, 3.5) and the API fixtures. A test that passed before the fix says so.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { shouldLogMove } from '../../src/game/moveOutcome';
import { loadShipLog, MAXIMUM_LOG_ENTRIES, shipLogKey, type ShipLogEntry } from '../../src/game/shipLog';
import { SESSION_STORAGE_KEY } from '../../src/game/storage';
import { readSavedVoyageId, rememberOpened } from '../../src/game/useSavedVoyage';
import { resumeSavedVoyage, startNewVoyage } from '../support/appScreen';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const OTHER_ID = 'b2c3d4e5f60718293a4b5c6d7e8f90a1';
const THIRD_ID = 'c3d4e5f60718293a4b5c6d7e8f90a1b2';
const START: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const LOAD_A: FakeAnswer = { status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const START_B: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON.replaceAll(SESSION_ID, OTHER_ID), headers: { ETag: '"1"' } };
const START_C: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON.replaceAll(SESSION_ID, THIRD_ID), headers: { ETag: '"1"' } };
const MOVED: FakeAnswer = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const REPLAYED: FakeAnswer = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"', 'Idempotent-Replayed': 'true' } };
const NOT_FOUND: FakeAnswer = { status: 404, body: JSON.stringify({ code: 'NOT_FOUND', message: 'x', requestId: 'req-404' }) };
const UNAVAILABLE: FakeAnswer = {
  status: 503,
  body: JSON.stringify({ code: 'STORE_UNAVAILABLE', message: 'x', requestId: 'req-503' }),
  headers: { 'Retry-After': '1' },
};
const ENTRY: ShipLogEntry = { day: 1, direction: 'east', text: 'Moved east to (1,0). 5 moves left.', requestId: null };
const ONE_MEGABYTE = 1024 * 1024;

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

const logLines = (): string[] => [...document.querySelectorAll('.ships-log li')].map((line) => line.textContent ?? '');
const settled = (): Promise<void> => waitFor(() => expect(element('#busy').hidden).toBe(true));

async function newGame(): Promise<void> {
  await startNewVoyage();
  await settled();
}

async function moveEast(): Promise<void> {
  fireEvent.click(element('[data-direction="east"]'));
  await settled();
}

async function loadById(id: string): Promise<void> {
  const user = userEvent.setup();
  await user.clear(element('#session-id'));
  await user.type(element('#session-id'), id);
  await user.click(element('#load-session'));
  await settled();
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('item 1: a replayed move is logged unless its key was logged already', () => {
  test('a lost answer, then Try again answered as a replay, gives exactly one log entry', async () => {
    // start, east (answer lost), Try again (the server replays it), then the live read.
    renderApp([START, 'network-failure', REPLAYED, MOVED]);
    await newGame();
    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('#try-again')).toBeTruthy());

    fireEvent.click(element('#try-again'));

    await waitFor(() => expect(logLines()).toEqual(['Day 1: The Argo rows east past the Clashing Rocks.']));
    await settled();
    expect(logLines()).toHaveLength(1);
  });

  test('shouldLogMove: a fresh answer and an unseen replay are logged, a replay of a logged key is not', () => {
    const logged = new Set(['key-1']);

    expect(shouldLogMove(logged, 'key-2', false)).toBe(true);
    expect(shouldLogMove(logged, 'key-2', true)).toBe(true);
    expect(shouldLogMove(logged, 'key-1', true)).toBe(false);
  });
});

describe('items 2 and 3: the in-memory log follows the active session', () => {
  test('play A, New game (B), Load A: the log is empty and nothing is written back', async () => {
    // start A, east on A, start B, load A, east on A.
    renderApp([START, MOVED, START_B, LOAD_A, MOVED]);
    await newGame();
    await moveEast();
    expect(logLines()).toHaveLength(1);
    await newGame();

    await loadById(SESSION_ID);

    expect(logLines()).toEqual([]);
    expect(localStorage.getItem(shipLogKey(SESSION_ID))).toBeNull();
    await moveEast();
    expect(logLines()).toHaveLength(1);
    expect(loadShipLog(SESSION_ID)).toHaveLength(1);
  });

  test('the saved log of a session is read once, not on every render', async () => {
    const reads = vi.spyOn(Storage.prototype, 'getItem');
    renderApp([START, MOVED]);
    await newGame();
    await moveEast();

    const readsOfThisLog = reads.mock.calls.filter(([key]) => key === shipLogKey(SESSION_ID)).length;

    expect(readsOfThisLog).toBe(1);
  });
});

describe('item 4: a saved log is untrusted input', () => {
  const save = (value: unknown): void => localStorage.setItem(shipLogKey(SESSION_ID), JSON.stringify(value));

  test.each([
    ['a fractional day', { ...ENTRY, day: 1.5 }],
    ['a negative day', { ...ENTRY, day: -1 }],
    ['a huge day', { ...ENTRY, day: 1_000_000_000 }],
    ['a 1 MB text', { ...ENTRY, text: 'x'.repeat(ONE_MEGABYTE) }],
    ['a 1 MB request id', { ...ENTRY, requestId: 'r'.repeat(ONE_MEGABYTE) }],
  ])('%s gives an empty log', (_name, entry) => {
    save([ENTRY, entry]);

    expect(loadShipLog(SESSION_ID)).toEqual([]);
  });

  test('NaN written by hand is not JSON, so the log is empty', () => {
    localStorage.setItem(shipLogKey(SESSION_ID), '[{"day":NaN,"direction":"east","text":"x","requestId":null}]');

    expect(loadShipLog(SESSION_ID)).toEqual([]);
  });

  test('a sound log still loads and keeps only the newest 50', () => {
    const sixty = Array.from({ length: MAXIMUM_LOG_ENTRIES + 10 }, (_unused, index) => ({ ...ENTRY, day: index }));
    save(sixty);

    const loaded = loadShipLog(SESSION_ID);

    expect(loaded).toHaveLength(50);
    expect(loaded[0]?.day).toBe(10);
  });
});

describe('items 5 and 6: a saved voyage that cannot be opened', () => {
  test('a saved id the server does not know shows the note only, not the error alert too', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);

    renderApp([NOT_FOUND]);
    await resumeSavedVoyage();

    await waitFor(() => expect(element('.resume-note').textContent).toContain('was forgotten'));
    expect(element('#error').textContent).toBe('');
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  test('a saved id that fails with a store outage is kept, with an error and a Forget this voyage button', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);

    renderApp([UNAVAILABLE]);
    await resumeSavedVoyage();

    await waitFor(() => expect(element('#error').textContent).toContain('STORE_UNAVAILABLE'));
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(SESSION_ID);
    expect(element('#forget-voyage').textContent).toBe('Forget this voyage');

    fireEvent.click(element('#forget-voyage'));

    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(document.querySelector('#forget-voyage')).toBeNull();
    expect((element('#session-id') as HTMLInputElement).value).toBe('');
  });

  test('a successful New game hides the Forget this voyage button', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    renderApp([UNAVAILABLE, START_B]);
    await resumeSavedVoyage();
    await waitFor(() => expect(element('#forget-voyage')).toBeTruthy());

    await newGame();

    expect(document.querySelector('#forget-voyage')).toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(OTHER_ID);
  });
});

describe('item 7 (a guard: it passed before the fix): New game removes the log of the session it leaves', () => {
  test('A, New game B, move on B, New game C: the saved logs of A and B are gone', async () => {
    renderApp([START, MOVED, START_B, MOVED, START_C]);
    await newGame();
    await moveEast();
    await newGame();
    await moveEast();
    expect(localStorage.getItem(shipLogKey(SESSION_ID))).toBeNull();
    expect(loadShipLog(OTHER_ID)).toHaveLength(1);

    await newGame();

    expect(localStorage.getItem(shipLogKey(OTHER_ID))).toBeNull();
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(THIRD_ID);
  });
});

describe('item 8: the saved id is trimmed once and only a valid id is saved', () => {
  test('readSavedVoyageId trims, and gives null for nothing or blanks', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, `  ${SESSION_ID}  `);
    expect(readSavedVoyageId()).toBe(SESSION_ID);

    localStorage.setItem(SESSION_STORAGE_KEY, '   ');
    expect(readSavedVoyageId()).toBeNull();

    localStorage.removeItem(SESSION_STORAGE_KEY);
    expect(readSavedVoyageId()).toBeNull();
  });

  test('rememberOpened saves a safe id and refuses one with a slash or a space', () => {
    rememberOpened('bad id/../x', false, null);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();

    rememberOpened(SESSION_ID, false, null);
    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(SESSION_ID);
  });
});
